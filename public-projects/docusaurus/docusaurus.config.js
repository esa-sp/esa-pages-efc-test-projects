const config = {
  title: 'ESA Docusaurus 静态用例',
  url: 'https://example.invalid',
  baseUrl: '/',
  trailingSlash: true,
  onBrokenLinks: 'throw',
  presets: [
    [
      'classic',
      {
        blog: false,
        docs: {},
        theme: { customCss: './src/css/custom.css' },
      },
    ],
  ],
  themeConfig: {
    navbar: {
      title: 'ESA Docusaurus',
      items: [{ to: '/docs/guide/esa-pages/', label: 'Docs', position: 'left' }],
    },
  },
};

export default config;
