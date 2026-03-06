import { useEffect, useState } from "react";

export default function Dashboard({ projects, loading, onFetch, onCreate, onOpen, onDelete, onSignOut, user }) {
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState("");

  useEffect(() => { onFetch(); }, [onFetch]);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    const project = await onCreate({ name: newName.trim() });
    setNewName("");
    setShowNew(false);
    onOpen(project.id);
  };

  const allProjects = [
    ...(projects.owned || []).map((p) => ({ ...p, isOwned: true })),
    ...(projects.shared || []).map((p) => ({ ...p, isOwned: false })),
  ].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));

  return (
    <div className="min-h-screen bg-[#0f1117]">
      {/* Nav */}
      <nav className="flex items-center justify-between px-6 py-4 border-b border-[#2a2d3a]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-green-500 to-green-700 flex items-center justify-center text-lg">
            🌿
          </div>
          <span className="font-bold text-white text-lg tracking-tight">Yard Dimension Tool</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-500">{user?.email}</span>
          <button onClick={onSignOut} className="text-sm text-gray-500 hover:text-white transition">
            Sign Out
          </button>
        </div>
      </nav>

      {/* Content */}
      <div className="max-w-5xl mx-auto px-6 py-10">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold text-white">Your Projects</h1>
          <button
            onClick={() => setShowNew(true)}
            className="px-5 py-2.5 bg-gradient-to-r from-green-500 to-green-700 rounded-lg text-white font-semibold text-sm hover:from-green-400 hover:to-green-600 transition"
          >
            + New Project
          </button>
        </div>

        {/* New project modal */}
        {showNew && (
          <div className="mb-6 p-5 bg-[#161822] border border-[#2a2d3a] rounded-xl flex gap-3 items-end">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                Project Name
              </label>
              <input
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCreate()}
                placeholder="e.g. 609 Maple St Backyard"
                className="w-full px-4 py-2.5 bg-[#0f1117] border border-[#2a2d3a] rounded-lg text-white text-sm focus:border-green-500 focus:outline-none"
              />
            </div>
            <button onClick={handleCreate} className="px-5 py-2.5 bg-green-600 hover:bg-green-500 rounded-lg text-white font-semibold text-sm transition">
              Create
            </button>
            <button onClick={() => setShowNew(false)} className="px-4 py-2.5 bg-[#252838] rounded-lg text-gray-400 text-sm hover:text-white transition">
              Cancel
            </button>
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="text-center py-20 text-gray-500">Loading projects...</div>
        )}

        {/* Empty state */}
        {!loading && allProjects.length === 0 && (
          <div className="text-center py-20">
            <div className="text-5xl mb-4">🏡</div>
            <h2 className="text-xl font-bold text-white mb-2">No projects yet</h2>
            <p className="text-gray-500 mb-6">Create your first project to start measuring yards</p>
            <button
              onClick={() => setShowNew(true)}
              className="px-6 py-3 bg-gradient-to-r from-green-500 to-green-700 rounded-lg text-white font-semibold transition"
            >
              + New Project
            </button>
          </div>
        )}

        {/* Project grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {allProjects.map((p) => (
            <div
              key={p.id}
              onClick={() => onOpen(p.id)}
              className="group bg-[#161822] border border-[#2a2d3a] rounded-xl overflow-hidden cursor-pointer hover:border-green-500/50 transition"
            >
              {/* Thumbnail */}
              <div className="h-36 bg-[#0f1117] flex items-center justify-center overflow-hidden">
                {p.image_url ? (
                  <img src={p.image_url} alt="" className="w-full h-full object-cover opacity-70 group-hover:opacity-90 transition" />
                ) : (
                  <span className="text-4xl opacity-30">📐</span>
                )}
              </div>
              {/* Info */}
              <div className="p-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-white text-sm truncate">{p.name}</h3>
                  {!p.isOwned && (
                    <span className="text-[10px] px-2 py-0.5 bg-blue-500/15 text-blue-400 rounded-full font-medium">
                      {p.role || "shared"}
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-500 mt-1 font-mono">
                  {new Date(p.updated_at).toLocaleDateString()}
                </p>
              </div>
              {/* Delete button for owned projects */}
              {p.isOwned && (
                <div className="px-4 pb-3">
                  <button
                    onClick={(e) => { e.stopPropagation(); onDelete(p.id); }}
                    className="text-xs text-gray-600 hover:text-red-400 transition"
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
