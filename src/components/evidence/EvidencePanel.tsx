import { FileText } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEvidenceStatus } from "@/hooks/useEvidenceStatus";
import EvidenceUploadForm from "./EvidenceUploadForm";
import EvidenceList from "./EvidenceList";
import EvidenceChecklist from "./EvidenceChecklist";

interface EvidencePanelProps {
  changeId: string;
  requesterId?: string;
}

export default function EvidencePanel({ changeId, requesterId }: EvidencePanelProps) {
  const { user, isAdmin } = useAuth();
  const evidenceStatus = useEvidenceStatus(changeId);

  // Determine permissions
  const isRequester = user?.id === requesterId;
  const canUpload = isAdmin || isRequester;
  const canDelete = isAdmin;

  // Filter evidence by gate
  const gate1Evidence = evidenceStatus.evidence.filter((e) => e.gate === "gate_1");
  const gate2Evidence = evidenceStatus.evidence.filter((e) => e.gate === "gate_2");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="h-5 w-5" />
          Evidencias
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Upload Form */}
        <EvidenceUploadForm
          changeId={changeId}
          onUploadComplete={evidenceStatus.refetch}
          canUpload={canUpload}
        />

        {/* Evidence Lists by Gate */}
        <Tabs defaultValue="gate_2">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="gate_1">
              Gate #1 Pre-QA ({gate1Evidence.length})
            </TabsTrigger>
            <TabsTrigger value="gate_2">
              Gate #2 Pre-Prod ({gate2Evidence.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="gate_1" className="mt-4">
            <EvidenceList
              evidence={gate1Evidence}
              canDelete={canDelete}
              onDelete={evidenceStatus.refetch}
            />
          </TabsContent>

          <TabsContent value="gate_2" className="mt-4 space-y-4">
            {/* Checklist for required evidence */}
            <EvidenceChecklist evidenceStatus={evidenceStatus} />

            <EvidenceList
              evidence={gate2Evidence}
              canDelete={canDelete}
              onDelete={evidenceStatus.refetch}
            />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
