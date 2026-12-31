import { redirect } from 'next/navigation';
import { AppBar } from '@/components/AppBar';
import { AccountForms } from '@/components/AccountForms';
import { getCurrentUser } from '@/lib/auth';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/conta');
  return (
    <><AppBar userName={user.name} /><main className={styles.page}>
      <header><h1>Sua conta</h1><p>{user.email}</p></header>
      <AccountForms name={user.name} email={user.email} />
    </main></>
  );
}
