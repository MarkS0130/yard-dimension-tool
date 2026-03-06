import { Router } from "express";
import { requireAuth, supabase } from "../middleware/auth.js";

export const collaboratorsRouter = Router();

// ─── List collaborators for a project ───
collaboratorsRouter.get("/:projectId", requireAuth, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("project_collaborators")
      .select(`
        id, role, created_at,
        user_id
      `)
      .eq("project_id", req.params.projectId);

    if (error) throw error;
    res.json(data || []);
  } catch (err) {
    console.error("List collaborators error:", err);
    res.status(500).json({ error: "Failed to fetch collaborators" });
  }
});

// ─── Add collaborator (by email) ───
collaboratorsRouter.post("/:projectId", requireAuth, async (req, res) => {
  try {
    const { email, role = "viewer" } = req.body;
    if (!email) return res.status(400).json({ error: "Email required" });

    // Verify requester owns the project
    const { data: project } = await supabase
      .from("projects")
      .select("user_id")
      .eq("id", req.params.projectId)
      .single();

    if (!project || project.user_id !== req.user.id) {
      return res.status(403).json({ error: "Only project owner can add collaborators" });
    }

    // Look up user by email
    const { data: users, error: lookupErr } = await supabase.auth.admin.listUsers();
    if (lookupErr) throw lookupErr;

    const targetUser = users.users.find((u) => u.email === email);
    if (!targetUser) {
      return res.status(404).json({ error: "User not found. They need to sign up first." });
    }

    // Add collaborator
    const { data, error } = await supabase
      .from("project_collaborators")
      .upsert({
        project_id: req.params.projectId,
        user_id: targetUser.id,
        role,
        invited_by: req.user.id,
      })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    console.error("Add collaborator error:", err);
    res.status(500).json({ error: "Failed to add collaborator" });
  }
});

// ─── Update collaborator role ───
collaboratorsRouter.patch("/:projectId/:collabId", requireAuth, async (req, res) => {
  try {
    const { role } = req.body;
    if (!["viewer", "editor"].includes(role)) {
      return res.status(400).json({ error: "Role must be viewer or editor" });
    }

    const { data, error } = await supabase
      .from("project_collaborators")
      .update({ role })
      .eq("id", req.params.collabId)
      .eq("project_id", req.params.projectId)
      .select()
      .single();

    if (error) throw error;
    res.json(data);
  } catch (err) {
    console.error("Update collaborator error:", err);
    res.status(500).json({ error: "Failed to update collaborator" });
  }
});

// ─── Remove collaborator ───
collaboratorsRouter.delete("/:projectId/:collabId", requireAuth, async (req, res) => {
  try {
    const { error } = await supabase
      .from("project_collaborators")
      .delete()
      .eq("id", req.params.collabId)
      .eq("project_id", req.params.projectId);

    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    console.error("Remove collaborator error:", err);
    res.status(500).json({ error: "Failed to remove collaborator" });
  }
});
