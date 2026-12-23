export interface IFigure {
    label: string;
    value: string;
}

/** A few results side by side. Labels may take two lines: they are never cut. */
export default function FigureRow({ figures }: Readonly<{ figures: IFigure[] }>) {
    return (
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-gray-200 bg-gray-200 tablet:auto-cols-fr tablet:grid-flow-col tablet:grid-cols-none">
            {figures.map((figure) => (
                <div key={figure.label} className="flex flex-col gap-0.5 bg-white px-4 py-3 last:odd:col-span-2 tablet:last:odd:col-span-1">
                    <dt className="order-1 text-sm text-gray-600">{figure.label}</dt>
                    <dd className="text-xl font-semibold text-gray-900">{figure.value}</dd>
                </div>
            ))}
        </dl>
    );
}
