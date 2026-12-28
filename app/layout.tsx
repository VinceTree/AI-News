import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "知新 AI · 新闻与科研日报",
  description: "按北京时间整理大模型新闻与前沿研究，查阅原文、方法图和中文解读。",
  robots: { index: false, follow: false },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
