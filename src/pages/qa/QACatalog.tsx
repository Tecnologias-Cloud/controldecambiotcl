 import { useEffect, useState, useCallback } from "react";
 import { useNavigate } from "react-router-dom";
import type { Json } from "@/integrations/supabase/types";
 import { supabase } from "@/integrations/supabase/client";
 import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
 import { Button } from "@/components/ui/button";
 import { Badge } from "@/components/ui/badge";
 import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
 import { Loader2, Package, Plus, RefreshCw, FileText, AlertTriangle, Shield } from "lucide-react";
 import { format } from "date-fns";
 import { es } from "date-fns/locale";
 import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogHeader,
   DialogTitle,
 } from "@/components/ui/dialog";
 import { ScrollArea } from "@/components/ui/scroll-area";
 
 interface QAVersion {
   id: number;
   tag: string;
   detected_at: string;
   source: string;
   notes: string | null;
   is_active: boolean;
 }
 
 interface ReleaseNoteItem {
   api: string;
   change: string;
   ticket: string;
   type: string;
 }
 
 interface CatalogRelease {
   version: string;
   release_date: string;
   summary: string;
   release_notes: {
     items: ReleaseNoteItem[];
   };
 }

interface ReleaseCatalogRow {
  tag: string;
  raw_json: Json;
  summary: string | null;
  date: string | null;
  has_security_fixes: boolean | null;
}
 
 export default function QACatalog() {
   const navigate = useNavigate();
   const [versions, setVersions] = useState<QAVersion[]>([]);
   const [isLoading, setIsLoading] = useState(true);
   const [releaseData, setReleaseData] = useState<Record<string, CatalogRelease | null>>({});
   const [isLoadingReleases, setIsLoadingReleases] = useState(false);
   const [selectedRelease, setSelectedRelease] = useState<CatalogRelease | null>(null);
   const [selectedTag, setSelectedTag] = useState<string | null>(null);
   const [isModalOpen, setIsModalOpen] = useState(false);
 
   const fetchVersions = async () => {
     setIsLoading(true);
     const { data, error } = await supabase
       .from("qa_versions")
       .select("*")
       .eq("is_active", true)
       .order("detected_at", { ascending: false });
 
     if (error) {
       console.error("Error fetching versions:", error);
     } else {
       setVersions(data || []);
     }
     setIsLoading(false);
   };
 
   const fetchReleaseData = useCallback(async (tags: string[]) => {
     if (tags.length === 0) return;
     
     setIsLoadingReleases(true);
     try {
      const { data, error } = await supabase
        .from("release_catalog")
        .select("tag, raw_json, summary, date, has_security_fixes")
        .in("tag", tags);

      if (error) {
        console.error('Error fetching release catalog:', error);
        return;
      }

      // Map results by tag
      const mappedData: Record<string, CatalogRelease | null> = {};
      for (const row of (data || []) as ReleaseCatalogRow[]) {
        const rawJson = row.raw_json as { release_notes?: { items?: ReleaseNoteItem[] } } | null;
        mappedData[row.tag] = {
          version: row.tag,
          release_date: row.date || '',
          summary: row.summary || '',
          release_notes: {
            items: rawJson?.release_notes?.items || []
          }
        };
       }
      setReleaseData(mappedData);
     } catch (error) {
       console.error('Error fetching release data:', error);
     } finally {
       setIsLoadingReleases(false);
     }
   }, []);
 
   const handleViewChanges = (tag: string) => {
     const release = releaseData[tag];
     setSelectedTag(tag);
     setSelectedRelease(release || null);
     setIsModalOpen(true);
   };
 
   const getSecurityItems = (items: ReleaseNoteItem[]): ReleaseNoteItem[] => {
     return items.filter(item => item.type?.toLowerCase() === 'security');
   };
 
   const hasSecurityItems = (tag: string): boolean => {
     const release = releaseData[tag];
     if (!release?.release_notes?.items) return false;
     return getSecurityItems(release.release_notes.items).length > 0;
   };
 
   useEffect(() => {
     fetchVersions();
   }, []);
 
   useEffect(() => {
     if (versions.length > 0) {
       const tags = versions.map(v => v.tag);
       fetchReleaseData(tags);
     }
   }, [versions, fetchReleaseData]);
 
   if (isLoading) {
     return (
       <div className="flex items-center justify-center h-64">
         <Loader2 className="h-8 w-8 animate-spin text-primary" />
       </div>
     );
   }
 
   return (
     <div className="space-y-6 animate-fade-in">
       <div className="flex items-center justify-between">
         <div>
           <h1 className="text-2xl font-bold text-foreground">Catálogo QA</h1>
           <p className="text-muted-foreground">Versiones disponibles para despliegue QA</p>
         </div>
         <div className="flex gap-2">
           <Button variant="outline" size="sm" onClick={() => { fetchVersions(); setReleaseData({}); }}>
             <RefreshCw className="h-4 w-4 mr-2" />
             Refrescar
           </Button>
           <Button onClick={() => navigate("/qa/nueva-solicitud")}>
             <Plus className="h-4 w-4 mr-2" />
             Nueva Solicitud QA
           </Button>
         </div>
       </div>
 
       <Card className="shadow-card">
         <CardHeader>
           <CardTitle className="flex items-center gap-2">
             <Package className="h-5 w-5 text-primary" />
             Versiones Detectadas
           </CardTitle>
           <CardDescription>
             Tags disponibles en Harbor para despliegue
           </CardDescription>
         </CardHeader>
         <CardContent>
           {versions.length === 0 ? (
             <div className="text-center py-8 text-muted-foreground">
               No hay versiones disponibles. Jenkins reportará nuevas versiones automáticamente.
             </div>
           ) : (
             <Table>
               <TableHeader>
                 <TableRow>
                   <TableHead>Tag</TableHead>
                   <TableHead>Fuente</TableHead>
                   <TableHead>Detectado</TableHead>
                   <TableHead>Notas</TableHead>
                   <TableHead>Release</TableHead>
                   <TableHead className="text-right">Acciones</TableHead>
                 </TableRow>
               </TableHeader>
               <TableBody>
                 {versions.map((version) => (
                   <TableRow key={version.id}>
                     <TableCell>
                       <Badge variant="outline" className="font-mono">
                         {version.tag}
                       </Badge>
                     </TableCell>
                     <TableCell>
                       <Badge variant="secondary">{version.source}</Badge>
                     </TableCell>
                     <TableCell>
                       {format(new Date(version.detected_at), "dd MMM yyyy HH:mm", { locale: es })}
                     </TableCell>
                     <TableCell className="max-w-xs truncate">
                       {version.notes || "-"}
                     </TableCell>
                     <TableCell>
                       {isLoadingReleases ? (
                         <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                       ) : releaseData[version.tag] ? (
                         <div className="flex items-center gap-2">
                           <Badge variant="secondary" className="text-xs">
                             <FileText className="h-3 w-3 mr-1" />
                             Info
                           </Badge>
                           {hasSecurityItems(version.tag) && (
                             <Badge variant="destructive" className="text-xs">
                               <Shield className="h-3 w-3 mr-1" />
                               Seg
                             </Badge>
                           )}
                         </div>
                       ) : (
                         <span className="text-xs text-muted-foreground">-</span>
                       )}
                     </TableCell>
                     <TableCell className="text-right">
                       <div className="flex items-center justify-end gap-2">
                         <Button
                           variant="outline"
                           size="sm"
                           onClick={() => handleViewChanges(version.tag)}
                           disabled={isLoadingReleases}
                         >
                           <FileText className="h-4 w-4 mr-1" />
                           Ver cambios
                         </Button>
                         <Button
                           variant="default"
                           size="sm"
                           onClick={() => navigate(`/qa/nueva-solicitud?tag=${version.tag}`)}
                         >
                           <Plus className="h-4 w-4 mr-1" />
                           Crear Solicitud
                         </Button>
                       </div>
                     </TableCell>
                   </TableRow>
                 ))}
               </TableBody>
             </Table>
           )}
         </CardContent>
       </Card>
 
       {/* Modal de Release Notes */}
       <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
         <DialogContent className="max-w-2xl max-h-[80vh]">
           <DialogHeader>
             <DialogTitle className="flex items-center gap-2">
               <FileText className="h-5 w-5" />
               Release Notes: {selectedTag}
             </DialogTitle>
             <DialogDescription>
               {selectedRelease 
                 ? `Fecha: ${selectedRelease.release_date || 'No especificada'}`
                 : 'Sin información disponible'}
             </DialogDescription>
           </DialogHeader>
 
           <ScrollArea className="max-h-[60vh] pr-4">
             {selectedRelease ? (
               <div className="space-y-4">
                 {/* Summary */}
                 {selectedRelease.summary && (
                   <div className="p-3 bg-muted rounded-lg">
                     <h4 className="font-medium mb-1">Resumen</h4>
                     <p className="text-sm text-muted-foreground">{selectedRelease.summary}</p>
                   </div>
                 )}
 
                 {/* Security Items */}
                 {selectedRelease.release_notes?.items && 
                   getSecurityItems(selectedRelease.release_notes.items).length > 0 && (
                   <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-lg">
                     <h4 className="font-medium mb-2 flex items-center gap-2 text-destructive">
                       <Shield className="h-4 w-4" />
                       Vulnerabilidades / Seguridad
                     </h4>
                     <div className="space-y-2">
                       {getSecurityItems(selectedRelease.release_notes.items).map((item, idx) => (
                         <div key={idx} className="text-sm p-2 bg-background rounded border">
                           <div className="flex items-center gap-2 mb-1">
                             <Badge variant="destructive" className="text-xs">{item.type}</Badge>
                             {item.ticket && (
                               <Badge variant="outline" className="text-xs font-mono">{item.ticket}</Badge>
                             )}
                           </div>
                           <p className="text-muted-foreground">{item.change}</p>
                           {item.api && (
                             <p className="text-xs text-muted-foreground mt-1">API: {item.api}</p>
                           )}
                         </div>
                       ))}
                     </div>
                   </div>
                 )}
 
                 {/* Other Items */}
                 {selectedRelease.release_notes?.items && (
                   <div>
                     <h4 className="font-medium mb-2">Cambios y Correcciones</h4>
                     <div className="space-y-2">
                       {selectedRelease.release_notes.items
                         .filter(item => item.type?.toLowerCase() !== 'security')
                         .map((item, idx) => (
                         <div key={idx} className="text-sm p-2 bg-muted/50 rounded border">
                           <div className="flex items-center gap-2 mb-1">
                             <Badge 
                               variant={item.type?.toLowerCase() === 'fix' ? 'default' : 'secondary'} 
                               className="text-xs"
                             >
                               {item.type || 'change'}
                             </Badge>
                             {item.ticket && (
                               <Badge variant="outline" className="text-xs font-mono">{item.ticket}</Badge>
                             )}
                           </div>
                           <p className="text-muted-foreground">{item.change}</p>
                           {item.api && (
                             <p className="text-xs text-muted-foreground mt-1">API: {item.api}</p>
                           )}
                         </div>
                       ))}
                     </div>
                   </div>
                 )}
               </div>
             ) : (
               <div className="flex flex-col items-center justify-center py-8 text-center">
                 <AlertTriangle className="h-12 w-12 text-muted-foreground mb-4" />
                 <h4 className="font-medium text-lg mb-2">Sin información de release</h4>
                 <p className="text-sm text-muted-foreground max-w-sm">
                   No hay información de release disponible para el tag <code className="font-mono bg-muted px-1 rounded">{selectedTag}</code> en el catálogo central de GitLab.
                 </p>
               </div>
             )}
           </ScrollArea>
         </DialogContent>
       </Dialog>
     </div>
   );
 }
