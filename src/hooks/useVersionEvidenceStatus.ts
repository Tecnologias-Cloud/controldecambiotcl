import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

// Required evidence categories for production approval
export const REQUIRED_EVIDENCE_CATEGORIES = [
  { key: "funcional", label: "Evidencia Funcional", description: "Pruebas funcionales del cambio" },
  { key: "tecnica", label: "Evidencia Técnica", description: "Documentación técnica del cambio" },
  { key: "rollback", label: "Plan de Rollback", description: "Evidencia del plan de rollback" },
  { key: "security", label: "Seguridad", description: "Análisis de seguridad (marcar N/A si no aplica)" },
] as const;

export type EvidenceCategory = typeof REQUIRED_EVIDENCE_CATEGORIES[number]["key"];

export interface VersionEvidenceFile {
  id: string;
  project_code: string;
  version_tag: string;
  gate: string;
  category: string;
  filename: string;
  gcs_object_path: string | null;
  link_url: string | null;
  content_type: string;
  size_bytes: number;
  checksum: string | null;
  uploaded_by: string;
  uploaded_by_name: string | null;
  comment: string | null;
  is_not_applicable: boolean;
  created_at: string;
}

export interface EvidenceCategoryStatus {
  category: EvidenceCategory;
  label: string;
  description: string;
  isComplete: boolean;
  isNotApplicable: boolean;
  files: VersionEvidenceFile[];
}

export interface VersionEvidenceStatus {
  isLoading: boolean;
  isComplete: boolean;
  categories: EvidenceCategoryStatus[];
  missingCategories: string[];
  evidence: VersionEvidenceFile[];
  refetch: () => Promise<void>;
}

export function useVersionEvidenceStatus(
  projectCode: string | undefined, 
  versionTag: string | undefined
): VersionEvidenceStatus {
  const [evidence, setEvidence] = useState<VersionEvidenceFile[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchEvidence = useCallback(async () => {
    if (!projectCode || !versionTag) {
      setEvidence([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from("version_evidence")
        .select("*")
        .eq("project_code", projectCode)
        .eq("version_tag", versionTag)
        .order("created_at", { ascending: false });

      if (error) throw error;
      
      // Cast the data to our interface
      setEvidence((data || []) as unknown as VersionEvidenceFile[]);
    } catch (error) {
      console.error("Error fetching version evidence:", error);
    } finally {
      setIsLoading(false);
    }
  }, [projectCode, versionTag]);

  useEffect(() => {
    fetchEvidence();
  }, [fetchEvidence]);

  // Build category status
  const categories: EvidenceCategoryStatus[] = REQUIRED_EVIDENCE_CATEGORIES.map((cat) => {
    const categoryFiles = evidence.filter((e) => e.category === cat.key);
    const hasFiles = categoryFiles.length > 0;
    const isNotApplicable = categoryFiles.some((e) => e.is_not_applicable);
    
    return {
      category: cat.key,
      label: cat.label,
      description: cat.description,
      isComplete: hasFiles || isNotApplicable,
      isNotApplicable,
      files: categoryFiles,
    };
  });

  const missingCategories = categories
    .filter((c) => !c.isComplete)
    .map((c) => c.label);

  const isComplete = missingCategories.length === 0;

  return {
    isLoading,
    isComplete,
    categories,
    missingCategories,
    evidence,
    refetch: fetchEvidence,
  };
}
