import { useState, useCallback } from "react";
import { useAuth } from "./hooks/useAuth.js";
import { useProjects } from "./hooks/useProjects.js";
import AuthPage from "./pages/AuthPage.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import DimensionCanvas from "./components/DimensionCanvas.jsx";

export default function App() {
  const { user, loading: authLoading, signUp, signIn, signInWithGoogle, signOut } = useAuth();
  const {
    projects, loading: projLoading, fetchProjects,
    createProject, updateProject, deleteProject, getProject, uploadImage,
  } = useProjects();

  const [currentView, setCurrentView] = useState("dashboard"); // dashboard | editor
  const [currentProject, setCurrentProject] = useState(null);
  const [editorLoading, setEditorLoading] = useState(false);

  const handleOpenProject = useCallback(async (id) => {
    setEditorLoading(true);
    try {
      const project = await getProject(id);
      setCurrentProject(project);
      setCurrentView("editor");
    } catch (err) {
      console.error("Failed to load project:", err);
    } finally {
      setEditorLoading(false);
    }
  }, [getProject]);

  const handleSave = useCallback(async (updates) => {
    if (!currentProject) return;
    const updated = await updateProject(currentProject.id, updates);
    setCurrentProject((prev) => ({ ...prev, ...updated }));
  }, [currentProject, updateProject]);

  const handleUploadImage = useCallback(async (file) => {
    if (!currentProject) return;
    return await uploadImage(currentProject.id, file);
  }, [currentProject, uploadImage]);

  const handleBack = useCallback(() => {
    setCurrentView("dashboard");
    setCurrentProject(null);
  }, []);

  const handleDelete = useCallback(async (id) => {
    if (window.confirm("Delete this project? This cannot be undone.")) {
      await deleteProject(id);
    }
  }, [deleteProject]);

  // Auth loading
  if (authLoading) {
    return (
      <div style={{
        minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
        background: "#0f1117", color: "#666",
      }}>
        Loading...
      </div>
    );
  }

  // Not logged in
  if (!user) {
    return (
      <AuthPage
        signUp={signUp}
        signIn={signIn}
        signInWithGoogle={signInWithGoogle}
      />
    );
  }

  // Editor loading
  if (editorLoading) {
    return (
      <div style={{
        minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
        background: "#0f1117", color: "#666",
      }}>
        Loading project...
      </div>
    );
  }

  // Editor view
  if (currentView === "editor" && currentProject) {
    return (
      <DimensionCanvas
        project={currentProject}
        onSave={handleSave}
        onBack={handleBack}
        onUploadImage={handleUploadImage}
      />
    );
  }

  // Dashboard
  return (
    <Dashboard
      projects={projects}
      loading={projLoading}
      onFetch={fetchProjects}
      onCreate={createProject}
      onOpen={handleOpenProject}
      onDelete={handleDelete}
      onSignOut={signOut}
      user={user}
    />
  );
}
