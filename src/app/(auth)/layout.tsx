import type { ReactNode } from "react";
import { ExampleShelf } from "@/components/auth/example-shelf";
import { Logo } from "@/components/layout/logo";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <main className="flex flex-col px-5 pt-6 pb-12 sm:px-10">
        <Logo />
        <div className="mx-auto grid w-full max-w-sm flex-1 settle-in content-center gap-7 py-12">
          {children}
        </div>
      </main>
      <aside className="hidden place-items-center p-10 lg:m-3 lg:grid lg:rounded-panel lg:glass">
        <ExampleShelf />
      </aside>
    </div>
  );
}
