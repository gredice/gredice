import Link from 'next/link';
export function KnowledgeTable({
    rows,
    base,
}: {
    rows: {
        id: string;
        title: string;
        properties: Record<string, string> | null;
    }[];
    base: '/knowledge' | '/admin/knowledge';
}) {
    const headings = Array.from(
        new Set(rows.flatMap((r) => Object.keys(r.properties ?? {}))),
    );
    if (!rows.length) return null;
    return (
        <div className="overflow-auto rounded-lg border">
            <table className="w-full text-left text-sm">
                <caption className="px-3 py-2 text-left font-semibold">
                    Arhivski zapisi · {rows.length}
                </caption>
                <thead className="bg-muted">
                    <tr>
                        <th className="p-2">Zapis</th>
                        {headings.map((h) => (
                            <th key={h} className="whitespace-nowrap p-2">
                                {h}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row) => (
                        <tr key={row.id} className="border-t align-top">
                            <td className="min-w-40 p-2">
                                <Link
                                    className="underline"
                                    prefetch={false}
                                    href={`${base}/${row.id}`}
                                >
                                    {row.title}
                                </Link>
                            </td>
                            {headings.map((h) => (
                                <td
                                    className="min-w-24 max-w-80 whitespace-pre-wrap break-words p-2 [overflow-wrap:anywhere]"
                                    key={h}
                                >
                                    {row.properties?.[h] || '—'}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
