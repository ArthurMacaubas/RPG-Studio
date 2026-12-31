import { BrandMark } from './BrandMark';
import styles from './Brand.module.css';

/** Assinatura do projeto. Dentro de uma campanha fica só o dado, na cor dela. */
export function Brand({ signed = false }: { signed?: boolean }) {
  return (
    <span className={`${styles.brand} ${signed ? styles.signed : ''}`}>
      <BrandMark size={signed ? 52 : 34} />
      <span className={styles.name}>RPG Studio{signed && <small>Arthur Macaúbas</small>}</span>
    </span>
  );
}
