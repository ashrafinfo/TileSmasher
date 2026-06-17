/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static HTML export configuration (analogous to the Vite base & outDir builds)
  output: 'export',
  
  // Set basePath to repository name if deploying to non-root subfolders
  // For standard deployment on GitHub Pages (username.github.io/repo-name):
  // basePath: '/your-repository-name',
  
  // Disable image optimization as Next.js server is not running on GitHub Pages static assets
  images: {
    unoptimized: true,
  },
  
  // Ensure strict slash configurations for standard assets
  trailingSlash: true,
};

module.exports = nextConfig;
