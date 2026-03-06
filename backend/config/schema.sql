-- ============================================
-- Yard Dimension Tool — Database Schema
-- Run this in your Supabase SQL Editor
-- ============================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ─── Projects ───
CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Untitled Project',
  description TEXT,
  image_url TEXT,
  image_width INTEGER,
  image_height INTEGER,
  scale_reference JSONB,           -- { pixelLength, realFeet }
  measurements JSONB DEFAULT '[]', -- array of ruler lines
  zones JSONB DEFAULT '[]',        -- array of zone rectangles
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── Collaborators ───
CREATE TABLE project_collaborators (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('viewer', 'editor', 'owner')),
  invited_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(project_id, user_id)
);

-- ─── Indexes ───
CREATE INDEX idx_projects_user_id ON projects(user_id);
CREATE INDEX idx_projects_updated ON projects(updated_at DESC);
CREATE INDEX idx_collab_project ON project_collaborators(project_id);
CREATE INDEX idx_collab_user ON project_collaborators(user_id);

-- ─── Auto-update updated_at ───
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER projects_updated_at
  BEFORE UPDATE ON projects
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─── Row Level Security ───
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_collaborators ENABLE ROW LEVEL SECURITY;

-- Users can see their own projects + projects shared with them
CREATE POLICY "Users can view own projects" ON projects
  FOR SELECT USING (
    auth.uid() = user_id
    OR id IN (
      SELECT project_id FROM project_collaborators
      WHERE user_id = auth.uid()
    )
  );

-- Users can insert their own projects
CREATE POLICY "Users can create projects" ON projects
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Users can update own projects or projects where they are editor/owner
CREATE POLICY "Users can update own/shared projects" ON projects
  FOR UPDATE USING (
    auth.uid() = user_id
    OR id IN (
      SELECT project_id FROM project_collaborators
      WHERE user_id = auth.uid() AND role IN ('editor', 'owner')
    )
  );

-- Users can delete only their own projects
CREATE POLICY "Users can delete own projects" ON projects
  FOR DELETE USING (auth.uid() = user_id);

-- Collaborator policies
CREATE POLICY "View collaborators for accessible projects" ON project_collaborators
  FOR SELECT USING (
    project_id IN (
      SELECT id FROM projects WHERE user_id = auth.uid()
    )
    OR user_id = auth.uid()
  );

CREATE POLICY "Project owners can manage collaborators" ON project_collaborators
  FOR ALL USING (
    project_id IN (
      SELECT id FROM projects WHERE user_id = auth.uid()
    )
  );

-- ─── Storage bucket policy (run after creating 'floor-plans' bucket) ───
-- In Supabase dashboard: Storage → floor-plans → Policies → Add:
-- INSERT: auth.uid() IS NOT NULL
-- SELECT: true (public read)
-- DELETE: auth.uid() = owner
