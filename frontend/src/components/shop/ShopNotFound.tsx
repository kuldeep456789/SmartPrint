import React from "react";
import Link from "next/link";
import { Store } from "lucide-react";
import { PageShell } from "@/components/layout/PageShell";
import { Button, Card } from "@/components/ui/primitives";

interface ShopNotFoundProps {
  slug: string;
}

export function ShopNotFound({ slug }: ShopNotFoundProps) {
  return (
    <PageShell showBrandHeader backHref="/" backLabel="Back to demo home">
      <Card className="mt-6 text-center space-y-4" padding="lg">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
          <Store className="h-7 w-7" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold text-[#0F172A]">Shop not found</h1>
          <p className="text-sm text-slate-600">
            No print shop matched the QR slug{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-[#0F172A]">
              {slug}
            </code>
            . Please scan a valid SmartPrint shop QR code.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:justify-center">
          <Link href="/s/rahul-xerox" className="w-full sm:w-auto">
            <Button variant="primary" fullWidth>
              Open Demo Shop (Rahul Xerox)
            </Button>
          </Link>
          <Link href="/" className="w-full sm:w-auto">
            <Button variant="outline" fullWidth>
              View All Demo Shops
            </Button>
          </Link>
        </div>
      </Card>
    </PageShell>
  );
}
