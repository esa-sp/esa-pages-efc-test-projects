import React from 'react';
import Link from '@docusaurus/Link';
import Layout from '@theme/Layout';

export default function Home() {
  return (
    <Layout title="Docusaurus on ESA">
      <main className="container margin-vert--lg">
        <h1>Docusaurus static regression</h1>
        <p>这个页面由 Docusaurus 经典预设预渲染。</p>
        <Link to="/docs/guide/esa-pages/">阅读 ESA Pages 文档</Link>
      </main>
    </Layout>
  );
}
