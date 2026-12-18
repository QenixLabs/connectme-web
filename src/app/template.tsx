export default function Template({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="route-content-enter">{children}</div>;
}
