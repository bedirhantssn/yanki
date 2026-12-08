import { LogoMark } from "./logo";

export function Splash() {
  return (
    <div className="flex h-full min-h-screen items-center justify-center">
      <div className="animate-pulse"><LogoMark size={56} /></div>
    </div>
  );
}
