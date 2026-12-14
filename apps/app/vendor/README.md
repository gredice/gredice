Admin operation photos use the hosted Retusha editor. The framework-independent
`@retusha/embed` client in this directory comes from
[AleksandarDev/retusha at 432a4c4](https://github.com/AleksandarDev/retusha/tree/432a4c4410e759896f3165f9c52ee362956f5f15/packages/embed).
Only the client is packaged. The editing UI runs at `https://retusha.com/embed`.

To update the client, run `npm pack ./packages/embed` in the Retusha checkout
after installing its dependencies. Replace the versioned archive here, update
the file dependency in `apps/app/package.json` and run `pnpm install` at the
Gredice root. Commit the tarball and lockfile together.
