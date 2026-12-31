import { FileExplorer } from '@/components/FileExplorer';

export default function ArquivosPage({ params }: { params: { id: string } }) {
  return (
    <FileExplorer
      campaignId={params.id}
      scope="active"
      title="Biblioteca"
    />
  );
}
