import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ToolsApp } from '@/components/ToolsApp';
import { TOOLS, type ToolId } from '@/lib/tools';

export const dynamicParams = false;
export function generateStaticParams() { return TOOLS.map((t) => ({ tool: t.id })); }
export async function generateMetadata({ params }: { params: Promise<{ tool: string }> }): Promise<Metadata> {
  const id = (await params).tool;
  const x = TOOLS.find((t) => t.id === id);
  return x ? { title: `${x.ar} مجاناً | نجم`, description: x.dAr, alternates: { canonical: `/tools/${x.id}` } } : {};
}
export default async function Page({ params }: { params: Promise<{ tool: string }> }) {
  const id = (await params).tool as ToolId;
  if (!TOOLS.some((t) => t.id === id)) notFound();
  return <ToolsApp tool={id} />;
}
