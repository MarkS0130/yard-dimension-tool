import { Router } from "express";
import { requireAuth, supabase } from "../middleware/auth.js";

export const projectsRouter = Router();

// ─── List user's projects ───
projectsRouter.get("/", requireAuth, async (req, res) => {
  try {
    // Own projects
    const { data: owned, error: e1 } = await supabase
      .from("projects")
      .select("id, name, description, image_url, updated_at, created_at")
      .eq("user_id", req.user.id)
      .order("updated_at", { ascending: false });

    if (e1) throw e1;

    // Shared with me
    const { data: collabs, error: e2 } = await supabase
      .from("project_collaborators")
      .select("project_id, role, projects(id, name, description, image_url, updated_at)")
      .eq("user_id", req.user.id);

    if (e2) throw e2;

    const shared = (collabs || []).map((c) => ({
      ...c.projects,
      role: c.role,
      isShared: true,
    }));

    res.json({
      owned: owned || [],
      shared,
    });
  } catch (err) {
    console.error("List projects error:", err);
    res.status(500).json({ error: "Failed to fetch projects" });
  }
});

// ─── Get single project ───
projectsRouter.get("/:id", requireAuth, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("projects")
      .select("*")
      .eq("id", req.params.id)
      .single();

    if (error) throw error;
    if (!data) return res.status(404).json({ error: "Project not found" });

    // Check access
    if (data.user_id !== req.user.id) {
      const { data: collab } = await supabase
        .from("project_collaborators")
        .select("role")
        .eq("project_id", req.params.id)
        .eq("user_id", req.user.id)
        .single();

      if (!collab) return res.status(403).json({ error: "Access denied" });
      data.userRole = collab.role;
    } else {
      data.userRole = "owner";
    }

    res.json(data);
  } catch (err) {
    console.error("Get project error:", err);
    res.status(500).json({ error: "Failed to fetch project" });
  }
});

// ─── Create project ───
projectsRouter.post("/", requireAuth, async (req, res) => {
  try {
    const { name, description, image_url, image_width, image_height } = req.body;

    const { data, error } = await supabase
      .from("projects")
      .insert({
        user_id: req.user.id,
        name: name || "Untitled Project",
        description,
        image_url,
        image_width,
        image_height,
      })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    console.error("Create project error:", err);
    res.status(500).json({ error: "Failed to create project" });
  }
});

// ─── Update project (measurements, zones, scale, etc.) ───
projectsRouter.patch("/:id", requireAuth, async (req, res) => {
  try {
    const allowed = [
      "name", "description", "image_url", "image_width", "image_height",
      "scale_reference", "measurements", "zones",
    ];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    const { data, error } = await supabase
      .from("projects")
      .update(updates)
      .eq("id", req.params.id)
      .select()
      .single();

    if (error) throw error;
    res.json(data);
  } catch (err) {
    console.error("Update project error:", err);
    res.status(500).json({ error: "Failed to update project" });
  }
});

// ─── Delete project ───
projectsRouter.delete("/:id", requireAuth, async (req, res) => {
  try {
    const { error } = await supabase
      .from("projects")
      .delete()
      .eq("id", req.params.id)
      .eq("user_id", req.user.id);

    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    console.error("Delete project error:", err);
    res.status(500).json({ error: "Failed to delete project" });
  }
});

// ─── Upload image (returns Supabase storage URL) ───
projectsRouter.post("/:id/upload", requireAuth, async (req, res) => {
  try {
    const { base64, filename, contentType } = req.body;
    if (!base64 || !filename) {
      return res.status(400).json({ error: "base64 and filename required" });
    }

    const buffer = Buffer.from(base64, "base64");
    const path = `${req.user.id}/${req.params.id}/${filename}`;

    const { data, error } = await supabase.storage
      .from("floor-plans")
      .upload(path, buffer, {
        contentType: contentType || "image/jpeg",
        upsert: true,
      });

    if (error) throw error;

    const { data: urlData } = supabase.storage
      .from("floor-plans")
      .getPublicUrl(path);

    // Update project with image URL
    await supabase
      .from("projects")
      .update({ image_url: urlData.publicUrl })
      .eq("id", req.params.id);

    res.json({ url: urlData.publicUrl });
  } catch (err) {
    console.error("Upload error:", err);
    res.status(500).json({ error: "Failed to upload image" });
  }
});
