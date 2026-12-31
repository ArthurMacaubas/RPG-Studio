import { redirect } from 'next/navigation';
import { AppBar } from '@/components/AppBar';
import { AccountForms } from '@/components/AccountForms';
import { PageHeader } from '@/components/ui/PageHeader';
import { getCurrentUser } from '@/lib/auth';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/conta');
  return (
    <><AppBar userName={user.name} /><main className={styles.page}>
      <PageHeader title="Sua conta" description={user.email} />
      <AccountForms name={user.name} email={user.email} />
    </main></>
  );
}
