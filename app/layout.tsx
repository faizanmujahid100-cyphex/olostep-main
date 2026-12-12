import "./style.css";
import "./explorer.css";
export const metadata = {
  title: "Cyphex Scout · Business research",
  description: "Research businesses and draft evidence-backed proposals.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
