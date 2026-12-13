import { cookies } from "next/headers";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  cookies();
  return <html><body>{children}</body></html>;
}
