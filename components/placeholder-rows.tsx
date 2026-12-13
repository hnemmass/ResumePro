export function PlaceholderRows({ wide = false }: { wide?: boolean }) {
  const width = wide ? "max-w-3xl" : "max-w-md";

  return (
    <div
      className={`mx-auto flex w-full ${width} flex-col gap-4 px-4 py-8`}
      aria-busy="true"
    >
      <span className="sr-only">Loading</span>
      <div className="h-8 w-1/2 rounded-md bg-muted" />
      <div className="h-11 rounded-md bg-muted" />
      <div className="h-11 rounded-md bg-muted" />
    </div>
  );
}
