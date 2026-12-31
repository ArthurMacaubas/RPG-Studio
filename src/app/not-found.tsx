import Link from 'next/link';
import { StatusPage } from '@/components/StatusPage';

export default function NotFound() {
  return <StatusPage title="Página não encontrada" message="O endereço não existe mais ou esta conta não tem acesso a ele.">
    <Link href="/">Ver minhas campanhas</Link>
  </StatusPage>;
}
