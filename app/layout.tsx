import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "知新 AI · 大模型动态、前沿科研与 AI 实战博客",
  description: "按北京时间整理一手社区动态与前沿论文，阅读海外作者教程、中文图解和练习。",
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
