import { planetStyle } from "@/lib/planet";

/** Evren simgesi: logo yüklendiyse o, yoksa Evren'e özgü renkli gezegen + baş harfler. */
export function SpaceIcon({ id, name, icon, size = 48, className = "" }: { id: string; name: string; icon?: string | null; size?: number; className?: string }) {
  if (icon) {
    // eslint-disable-next-line @next/next/no-img-element -- küçük, kendi sunucumuzdan
    return <img src={icon} alt="" aria-hidden width={size} height={size} className={`shrink-0 object-cover ${className}`} style={{ width: size, height: size }} />;
  }
  return (
    <span className={`flex shrink-0 items-center justify-center font-bold text-white ${className}`} style={{ ...planetStyle(id), width: size, height: size, fontSize: size * 0.33 }}>
      {name.trim().slice(0, 2).toLocaleUpperCase("tr")}
    </span>
  );
}
