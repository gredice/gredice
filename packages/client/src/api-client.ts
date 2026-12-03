import type { AppType } from 'api/routes';
import { createDevSafeFetch, getAppUrl } from './shared';

type ApiRequestInit = {
    init?: RequestInit;
    fetch?: typeof fetch;
    headers?:
        | Record<string, string>
        | (() => Record<string, string> | Promise<Record<string, string>>);
};

type RequestData = {
    param?: Record<string, string | undefined>;
    query?: Record<string, string | (string | undefined)[] | undefined>;
    header?: Record<string, string | undefined>;
    cookie?: Record<string, string | undefined>;
    form?: Record<
        string,
        (Blob | string) | (Blob | string | undefined)[] | undefined
    >;
    json?: unknown;
};

type ResultStatus<Status extends number> = number extends Status
    ? boolean
    : Status extends number
      ? `${Status}` extends `2${number}`
          ? true
          : false
      : never;

type Result<Endpoint> = Endpoint extends {
    output: infer Output;
    status: infer Status extends number;
    outputFormat: infer Format;
}
    ? Omit<Response, 'status' | 'ok' | 'json' | 'text'> & {
          readonly status: Status;
          readonly ok: ResultStatus<Status>;
          json(): Promise<
              Format extends 'json'
                  ? Output
                  : Format extends 'text'
                    ? never
                    : unknown
          >;
          text(): Promise<Format extends 'text' ? Output : string>;
      }
    : never;

type EndpointStatus<Endpoint> = Endpoint extends { status: infer Status }
    ? Status
    : never;

// The session and route layers can return errors without a JSON body.
type FrameworkError<Status extends number> = [Status] extends [never]
    ? never
    : Result<{ output: string; status: Status; outputFormat: 'text' }>;

type RequestResult<Endpoint> =
    | Result<Endpoint>
    | FrameworkError<Exclude<401 | 404 | 405 | 500, EndpointStatus<Endpoint>>>;

type Request<Input, Endpoint> =
    Record<never, never> extends Input
        ? (
              input?: Input,
              options?: ApiRequestInit,
          ) => Promise<RequestResult<Endpoint>>
        : (
              input: Input,
              options?: ApiRequestInit,
          ) => Promise<RequestResult<Endpoint>>;

type EndpointInput<Endpoint> = Endpoint extends { input: infer Input }
    ? Input
    : never;

type LocationInput<Input> = Input extends unknown
    ? Pick<Input, Extract<keyof Input, 'param' | 'query'>>
    : never;

type EndpointMethods<Endpoints> = {
    [Method in keyof Endpoints]: Request<
        EndpointInput<Endpoints[Method]>,
        Endpoints[Method]
    >;
} & {
    $url(input?: LocationInput<EndpointInput<Endpoints[keyof Endpoints]>>): URL;
    $path(
        input?: LocationInput<EndpointInput<Endpoints[keyof Endpoints]>>,
    ): string;
};

type PathChain<Path extends string, Endpoints> = Path extends `/${infer Rest}`
    ? PathChain<Rest, Endpoints>
    : Path extends `${infer Segment}/${infer Rest}`
      ? { [Key in Segment]: PathChain<Rest, Endpoints> }
      : {
            [Key in Path extends ''
                ? 'index'
                : Path]: EndpointMethods<Endpoints>;
        };

type Intersection<Value> = (
    Value extends unknown
        ? (value: Value) => void
        : never
) extends (value: infer Combined) => void
    ? Combined
    : never;

type ApiClient = Intersection<
    {
        [Path in keyof AppType & string]: PathChain<Path, AppType[Path]>;
    }[keyof AppType & string]
>;

export type InferRequestType<Method> = Method extends (
    ...args: infer Args
) => unknown
    ? NonNullable<Args[0]>
    : never;

type ResponseBody<ResponseType, Status> = ResponseType extends {
    status: infer ActualStatus;
    json(): Promise<infer Body>;
}
    ? ActualStatus extends Status
        ? Body
        : never
    : never;

export type InferResponseType<
    Method,
    Status extends number = number,
> = Method extends (...args: infer _Args) => Promise<infer ResponseType>
    ? ResponseBody<ResponseType, Status>
    : never;

export type ClientMode = 'authenticated' | 'public';

export type ClientOptions = {
    auth?: ClientMode;
};

function resolveClientMode(options?: boolean | ClientOptions): ClientMode {
    if (typeof options === 'boolean') {
        return options ? 'authenticated' : 'public';
    }

    return options?.auth ?? 'public';
}

function makePath(parts: string[], input?: RequestData) {
    const segments = parts.at(-1) === 'index' ? parts.slice(0, -1) : parts;
    const path = segments
        .map((segment) => {
            const param = /^:([^?{]+)(?:\{.*\})?\??$/.exec(segment)?.[1];
            return param && input?.param && Object.hasOwn(input.param, param)
                ? input.param[param]
                : segment;
        })
        .filter((segment) => segment)
        .join('/');
    const search = new URLSearchParams();
    for (const [name, value] of Object.entries(input?.query ?? {})) {
        for (const entry of Array.isArray(value) ? value : [value]) {
            if (entry !== undefined) search.append(name, entry);
        }
    }
    return search.size ? `/${path}?${search}` : `/${path}`;
}

async function sendRequest(
    url: string,
    method: string,
    mode: ClientMode,
    baseFetch: typeof fetch,
    input?: RequestData,
    options?: ApiRequestInit,
) {
    const optionHeaders =
        typeof options?.headers === 'function'
            ? await options.headers()
            : options?.headers;
    const headers = new Headers();
    for (const [name, value] of Object.entries({
        ...input?.header,
        ...optionHeaders,
    })) {
        if (value !== undefined) headers.set(name, value);
    }
    const cookies = Object.entries(input?.cookie ?? {}).flatMap(
        ([name, value]) =>
            value === undefined ? [] : [`${name}=${encodeURIComponent(value)}`],
    );
    if (cookies.length > 0) headers.set('Cookie', cookies.join('; '));

    let body: BodyInit | undefined;
    if (input?.json !== undefined) {
        headers.set('Content-Type', 'application/json');
        body = JSON.stringify(input.json);
    } else if (input?.form) {
        const form = new FormData();
        for (const [name, value] of Object.entries(input.form)) {
            for (const entry of Array.isArray(value) ? value : [value]) {
                if (entry !== undefined) form.append(name, entry);
            }
        }
        body = form;
    }

    const init = {
        method,
        headers,
        body: method === 'GET' || method === 'HEAD' ? undefined : body,
        ...options?.init,
    };
    if (options?.fetch) return options.fetch(url, init);

    const requestHeaders = new Headers(init.headers);
    if (mode === 'public') requestHeaders.delete('Authorization');
    return baseFetch(url, {
        ...init,
        headers: requestHeaders,
        credentials: mode === 'authenticated' ? 'include' : 'same-origin',
    });
}

function createRequestTree(
    baseUrl: string,
    mode: ClientMode,
    baseFetch: typeof fetch,
    parts: string[],
) {
    return new Proxy(
        (input?: RequestData, options?: ApiRequestInit) => {
            const operation = parts.at(-1);
            const path = makePath(parts.slice(0, -1), input);
            if (operation === '$url') return new URL(baseUrl + path);
            if (operation === '$path') return path;
            if (!operation?.startsWith('$')) return;
            return sendRequest(
                baseUrl + path,
                operation.slice(1).toUpperCase(),
                mode,
                baseFetch,
                input,
                options,
            );
        },
        {
            get(_target, key) {
                if (typeof key === 'string' && key !== 'then') {
                    return createRequestTree(baseUrl, mode, baseFetch, [
                        ...parts,
                        key,
                    ]);
                }
            },
        },
    );
}

function createClient(mode: ClientMode): ApiClient {
    return createRequestTree(
        getAppUrl().replace(/\/+$/, ''),
        mode,
        createDevSafeFetch(),
        [],
    ) as unknown as ApiClient;
}

export function client(options?: boolean | ClientOptions) {
    return createClient(resolveClientMode(options));
}

export function clientAuthenticated() {
    return createClient('authenticated');
}

export function clientPublic() {
    return createClient('public');
}

export type GardenResponse = InferResponseType<
    ReturnType<typeof client>['api']['gardens'][':gardenId']['$get'],
    200
>;

export type PublicGardenResponse = InferResponseType<
    ReturnType<typeof client>['api']['gardens'][':gardenId']['public']['$get'],
    200
>;

export type PublicGardensResponse = InferResponseType<
    ReturnType<typeof client>['api']['gardens']['public']['$get'],
    200
>;
