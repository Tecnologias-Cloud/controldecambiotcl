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

export interface EvidenceFile {
  id: string;
  change_id: string;
  gate: "gate_1" | "gate_2";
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
  files: EvidenceFile[];
}

export interface EvidenceStatus {
  isLoading: boolean;
  isComplete: boolean;
  categories: EvidenceCategoryStatus[];
  missingCategories: string[];
  evidence: EvidenceFile[];
  refetch: () => Promise<void>;
}

export function useEvidenceStatus(changeId: string | undefined): EvidenceStatus {
  const [evidence, setEvidence] = useState<EvidenceFile[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchEvidence = useCallback(async () => {
    if (!changeId) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      const response = await supabase.functions.invoke("evidence-list", {
        body: { change_id: changeId },
        headers: session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : undefined,
      });

      if (response.data?.ok) {
        setEvidence(response.data.evidence || []);
      }
    } catch (error) {
      console.error("Error fetching evidence status:", error);
    } finally {
      setIsLoading(false);
    }
  }, [changeId]);

  useEffect(() => {
    fetchEvidence();
  }, [fetchEvidence]);

  // Filter only Gate #2 (pre-production) evidence
  const gate2Evidence = evidence.filter((e) => e.gate === "gate_2");

  // Build category status
  const categories: EvidenceCategoryStatus[] = REQUIRED_EVIDENCE_CATEGORIES.map((cat) => {
    const categoryFiles = gate2Evidence.filter((e) => e.category === cat.key);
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
