Admin operation photos use the hosted Retusha editor in Croatian. The framework-independent
`@retusha/embed` client in this directory comes from
[AleksandarDev/retusha at 994393b](https://github.com/AleksandarDev/retusha/tree/994393b826d81507e7e4612e2970967c88c93ec2/packages/embed).
Only the client is packaged. The editing UI runs at `https://retusha.com/embed`.

To update the client, run `npm pack ./packages/embed` in the Retusha checkout
after installing its dependencies. Replace the versioned archive here, update
the file dependency in `apps/app/package.json` and run `pnpm install` at the
Gredice root. Commit the tarball and lockfile together.
