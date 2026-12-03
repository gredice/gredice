import type { documentedRoutes } from '../app/api/_handlers/routeManifest';
import type { Endpoint } from '../lib/http/apiRoute';

type Manifest = typeof documentedRoutes;

type FullPath<
    Group extends string,
    Path extends string,
> = `/api/${Group}${Path extends '/' ? '' : Path}`;

type ApiOperation<Group extends string, Route> = Route extends {
    path: infer Path extends string;
    method: infer Method extends string;
    route: infer Handler;
}
    ? {
          path: FullPath<Group, Path>;
          method: `$${Method}`;
          contract: Endpoint<Handler>;
      }
    : never;

type Operations = {
    [Group in keyof Manifest]: ApiOperation<Group, Manifest[Group][number]>;
}[keyof Manifest];

export type AppType = {
    [Path in Operations['path']]: {
        [Operation in Extract<
            Operations,
            { path: Path }
        > as Operation['method']]: Operation['contract'];
    };
};
