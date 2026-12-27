import "./globals.css";
export const metadata = {
  title: "Quick Chat",
  description: "Private one-to-one conversations in real time.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
