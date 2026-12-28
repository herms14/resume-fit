import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Resume Fit',
    description: 'Rate your fit for a job posting and tailor your resume to it.',
    minimum_chrome_version: '116',
    permissions: ['activeTab', 'scripting', 'storage', 'sidePanel'],
    host_permissions: ['https://www.linkedin.com/*', 'https://api.openai.com/*'],
    action: { default_title: 'Open Resume Fit' },
  },
});
