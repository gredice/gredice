/** @type {import('next').NextConfig} */
const config = {
    experimental: { goRoutes: process.env.GREDICE_BENCH_GO === '1' },
    poweredByHeader: false,
};

export default config;
