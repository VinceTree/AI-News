import type { Metadata } from "next";
import "./globals.css";
import "./studio.css";
import "./library.css";

export const metadata: Metadata = {
  title: "知新 AI · 大模型动态、前沿科研与 AI 技术博客",
  description:
    "按北京时间整理一手社区动态与前沿论文，阅读全球 AI 技术作者的原创研究、工程实践和中文导读。",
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
