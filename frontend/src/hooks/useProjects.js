import { useState, useCallback } from "react";
import { apiFetch } from "../lib/supabase.js";

export function useProjects() {
  const [projects, setProjects] = useState({ owned: [], shared: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch("/api/projects");
      setProjects(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const getProject = useCallback(async (id) => {
    const data = await apiFetch(`/api/projects/${id}`);
    return data;
  }, []);

  const createProject = useCallback(async (project) => {
    const data = await apiFetch("/api/projects", {
      method: "POST",
      body: JSON.stringify(project),
    });
    return data;
  }, []);

  const updateProject = useCallback(async (id, updates) => {
    const data = await apiFetch(`/api/projects/${id}`, {
      method: "PATCH",
      body: JSON.stringify(updates),
    });
    return data;
  }, []);

  const deleteProject = useCallback(async (id) => {
    await apiFetch(`/api/projects/${id}`, { method: "DELETE" });
    setProjects((prev) => ({
      ...prev,
      owned: prev.owned.filter((p) => p.id !== id),
    }));
  }, []);

  const uploadImage = useCallback(async (projectId, file) => {
    const base64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(",")[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const data = await apiFetch(`/api/projects/${projectId}/upload`, {
      method: "POST",
      body: JSON.stringify({
        base64,
        filename: file.name,
        contentType: file.type,
      }),
    });
    return data.url;
  }, []);

  return {
    projects, loading, error,
    fetchProjects, getProject, createProject,
    updateProject, deleteProject, uploadImage,
  };
}
