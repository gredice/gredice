import { InvalidCursorError } from '@gredice/js/pagination';
import type { toOpenAPISchema } from '@standard-community/standard-openapi';
import {
    corsAllowHeaders,
    corsAllowMethods,
    resolveCorsOrigin,
} from './corsOrigins';

type Environment = { Variables?: object };
type Variables<E> = E extends { Variables: infer V }
    ? V
    : Record<string, unknown>;
type Params = Record<string, string | string[] | undefined>;
type ParsedParams = Record<string, string>;
type InputTarget = 'json' | 'param' | 'query' | 'header';
type Status = number;

declare const responseContract: unique symbol;

type ApiResponse<Output, Code extends Status, Format> = Response & {
    readonly [responseContract]: {
        output: Output;
        status: Code;
        outputFormat: Format;
    };
};

type NonJson = bigint | symbol | ((...args: never[]) => unknown);
type JsonOutput<
    T,
    Depth extends readonly unknown[] = [],
> = Depth['length'] extends 12
    ? T
    : T extends { toJSON(): infer U }
      ? JsonOutput<U, [unknown, ...Depth]>
      : T extends NonJson
        ? never
        : T extends readonly unknown[]
          ? {
                [K in keyof T]:
                    | JsonOutput<Exclude<T[K], undefined>, [unknown, ...Depth]>
                    | (undefined extends T[K] ? null : never);
            }
          : T extends object
            ? {
                  [K in keyof T as T[K] extends NonJson
                      ? never
                      : K]: JsonOutput<T[K], [unknown, ...Depth]>;
              }
            : T;

class ApiRequest<out Parsed> {
    readonly #url: URL;
    readonly #params: ParsedParams;
    readonly #validated = new Map<InputTarget, unknown>();
    #body?: Promise<unknown>;

    constructor(
        readonly raw: Request,
        params: Params,
    ) {
        this.#url = new URL(raw.url);
        this.#params = Object.fromEntries(
            Object.entries(params).flatMap(([key, value]) =>
                value === undefined
                    ? []
                    : [[key, Array.isArray(value) ? value.join('/') : value]],
            ),
        );
    }

    get method() {
        return this.raw.method;
    }

    get url() {
        return this.raw.url;
    }

    get path() {
        return this.#url.pathname;
    }

    header(name: string) {
        return this.raw.headers.get(name) ?? undefined;
    }

    param(name: string): string;
    param(): ParsedParams;
    param(name?: string) {
        return name === undefined ? this.#params : this.#params[name];
    }

    query(name: string): string | undefined;
    query(): Record<string, string>;
    query(name?: string) {
        if (name !== undefined)
            return this.#url.searchParams.get(name) ?? undefined;
        return Object.fromEntries(
            new Set(this.#url.searchParams.keys())
                .values()
                .map((key) => [key, this.#url.searchParams.get(key) ?? '']),
        );
    }

    queryValues() {
        return Object.fromEntries(
            new Set(this.#url.searchParams.keys()).values().map((key) => {
                const values = this.#url.searchParams.getAll(key);
                return [key, values.length === 1 ? values[0] : values];
            }),
        );
    }

    json<T = unknown>() {
        this.#body ??= this.raw.json();
        return this.#body as Promise<T>;
    }

    setValidated(target: InputTarget, value: unknown) {
        this.#validated.set(target, value);
    }

    valid<K extends InputTarget>(
        target: K,
    ): (Parsed & Record<InputTarget, unknown>)[K];
    valid(target: InputTarget) {
        return this.#validated.get(target);
    }
}

export class ApiContext<E extends Environment = Environment, Parsed = unknown> {
    readonly req: ApiRequest<Parsed>;
    readonly #variables = new Map<PropertyKey, unknown>();
    readonly #headers = new Headers();
    #response?: Response;

    constructor(request: Request, params: Params = {}) {
        this.req = new ApiRequest(request, params);
    }

    get<K extends keyof Variables<E>>(key: K) {
        return this.#variables.get(key) as Variables<E>[K];
    }

    set<K extends keyof Variables<E>>(key: K, value: Variables<E>[K]) {
        this.#variables.set(key, value);
    }

    get res() {
        return this.#response ?? this.notFound();
    }

    set res(response: Response) {
        this.#response = response;
    }

    header(
        name: string,
        value: string | undefined,
        options?: { append?: boolean },
    ) {
        if (value === undefined) {
            this.#headers.delete(name);
        } else if (options?.append) {
            this.#headers.append(name, value);
        } else {
            this.#headers.set(name, value);
        }
    }

    json<T, Code extends Status = 200>(
        data: T,
        status?: Code | (ResponseInit & { status: Code }),
        headers?: HeadersInit,
    ) {
        const init = typeof status === 'object' ? status : { status, headers };
        return Response.json(data, init) as ApiResponse<
            JsonOutput<T>,
            Code,
            'json'
        >;
    }

    text<Code extends Status = 200>(body: string, status?: Code) {
        return new Response(body, {
            status,
            headers: { 'Content-Type': 'text/plain; charset=UTF-8' },
        }) as ApiResponse<string, Code, 'text'>;
    }

    html<Code extends Status = 200>(body: string, status?: Code) {
        return new Response(body, {
            status,
            headers: { 'Content-Type': 'text/html; charset=UTF-8' },
        }) as ApiResponse<string, Code, 'text'>;
    }

    body<Code extends Status = 200>(
        body: BodyInit | null,
        status?: Code,
        headers?: HeadersInit,
    ) {
        return new Response(body, { status, headers }) as ApiResponse<
            unknown,
            Code,
            'body'
        >;
    }

    newResponse(body: BodyInit | null, init: ResponseInit) {
        return new Response(body, init);
    }

    redirect(location: string, status = 302) {
        const header = Array.from(location).some(
            (character) => character.charCodeAt(0) > 0xff,
        )
            ? encodeURI(location)
            : location;
        return new Response(null, { status, headers: { Location: header } });
    }

    notFound() {
        return this.text('404 Not Found', 404);
    }

    finish() {
        const response = this.res;
        const headers = new Headers(response.headers);
        for (const [name, value] of this.#headers) {
            if (name !== 'set-cookie') headers.set(name, value);
        }
        for (const cookie of this.#headers.getSetCookie()) {
            headers.append('Set-Cookie', cookie);
        }
        applyCors(headers, this.req.raw);
        return new Response(this.req.method === 'HEAD' ? null : response.body, {
            status: response.status,
            statusText: response.statusText,
            headers,
        });
    }
}

function applyCors(headers: Headers, request: Request) {
    const origin = resolveCorsOrigin(request.headers.get('Origin') ?? '');
    if (origin) headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Credentials', 'true');
    headers.append('Vary', 'Origin');
}

export function apiOptions(request: Request) {
    const headers = new Headers({
        'Access-Control-Allow-Headers': corsAllowHeaders.join(','),
        'Access-Control-Allow-Methods': corsAllowMethods.join(','),
    });
    applyCors(headers, request);
    headers.append('Vary', 'Access-Control-Request-Headers');
    return new Response(null, {
        status: 204,
        statusText: 'No Content',
        headers,
    });
}

export function apiNotFound(request: Request) {
    return new ApiContext(request).finish();
}

export type Next = () => Promise<void>;
type MaybePromise<T> = T | Promise<T>;
// biome-ignore lint/suspicious/noConfusingVoidType: Middleware can finish by calling next without returning a response.
type MiddlewareResult = void | Response;
export type MiddlewareHandler<E extends Environment = Environment> = (
    context: ApiContext<E>,
    next: Next,
) => MaybePromise<MiddlewareResult>;

type StandardSchema = Parameters<typeof toOpenAPISchema>[0];

type SchemaInput<S extends StandardSchema> = NonNullable<
    S['~standard']['types']
>['input'];
type SchemaOutput<S extends StandardSchema> = NonNullable<
    S['~standard']['types']
>['output'];
type ValidationHook<T extends InputTarget> = (
    result: { data: unknown; target: T } & (
        | { success: true }
        | {
              success: false;
              error: NonNullable<
                  Awaited<
                      ReturnType<StandardSchema['~standard']['validate']>
                  >['issues']
              >;
          }
    ),
    context: ApiContext,
) => MaybePromise<unknown>;

export function validator<
    const T extends InputTarget,
    S extends StandardSchema,
>(target: T, schema: S, hook?: ValidationHook<T>) {
    const validate: MiddlewareHandler = async (context, next) => {
        let data: unknown;
        switch (target) {
            case 'json': {
                const mediaType =
                    context.req
                        .header('Content-Type')
                        ?.split(';', 1)[0]
                        ?.trim() ?? '';
                if (/^application\/(?:[\w.-]+\+)?json$/i.test(mediaType)) {
                    try {
                        data = await context.req.json();
                    } catch {
                        return context.text(
                            'Malformed JSON in request body',
                            400,
                        );
                    }
                } else data = {};
                break;
            }
            case 'param':
                data = context.req.param();
                break;
            case 'query':
                data = context.req.queryValues();
                break;
            case 'header':
                data = Object.fromEntries(context.req.raw.headers);
                break;
        }
        const result = await schema['~standard'].validate(data);
        if (hook) {
            const response = await hook(
                result.issues
                    ? { data, success: false, error: result.issues, target }
                    : { data, success: true, target },
                context,
            );
            if (response instanceof Response) return response;
        }
        if (result.issues) {
            const publicData = target === 'header' ? {} : data;
            return context.json(
                { data: publicData, error: result.issues, success: false },
                400,
            );
        }
        context.req.setValidated(target, result.value);
        await next();
    };
    return Object.assign(validate, { validation: { target, schema } });
}

export type ApiDescription = {
    readonly description: Readonly<Record<string, unknown>>;
};

type Step<E extends Environment> = MiddlewareHandler<E> | ApiDescription;
type ValidationMap<
    Steps extends readonly unknown[],
    Mode extends 'input' | 'output',
> = {
    [S in Steps[number] as S extends {
        validation: { target: infer T extends InputTarget };
    }
        ? T
        : never]: S extends {
        validation: { schema: infer V extends StandardSchema };
    }
        ? Mode extends 'input'
            ? SchemaInput<V>
            : SchemaOutput<V>
        : never;
};

type ParamName<S extends string> = S extends `${infer Name}{.+}` ? Name : S;
type RouteParams<Path extends string> = Path extends `${string}/:${infer Tail}`
    ? Tail extends `${infer Segment}/${infer Rest}`
        ? ParamName<Segment> | RouteParams<`/${Rest}`>
        : ParamName<Tail>
    : never;
type RouteInput<
    Path extends string,
    Validation,
> = 'param' extends keyof Validation
    ? Validation
    : RouteParams<Path> extends never
      ? Validation
      : Validation & { param: Record<RouteParams<Path>, string> };

type EndpointResponse<R> = R extends Response
    ? R extends { readonly [responseContract]: infer Contract }
        ? Contract
        : { output: unknown; status: number; outputFormat: 'body' }
    : never;

type RouteHandler = (
    request: Request,
    routeContext?: { params: Promise<Params> },
) => Promise<Response>;

// Next.js resolves static segments before checking the HTTP method. Supply the
// literal parameter when another method belongs to a sibling dynamic route.
export function withApiParams(
    handler: RouteHandler,
    fixed: Params,
): RouteHandler {
    return async (request, routeContext) =>
        handler(request, {
            params: Promise.resolve({
                ...(await routeContext?.params),
                ...fixed,
            }),
        });
}

export type ApiRoute = {
    path: string;
    handler: RouteHandler;
    documentation: ApiDescription['description'] | undefined;
    validation: ReadonlyArray<{ target: InputTarget; schema: StandardSchema }>;
};

declare const endpointContract: unique symbol;

export type Endpoint<R> = R extends { readonly [endpointContract]: infer E }
    ? E
    : never;

export function defineApiRoute<E extends Environment = Environment>({
    onError = (error) => console.error(error),
}: {
    onError?: (error: unknown, path: string) => void;
} = {}) {
    return function define<
        const Path extends string,
        const Steps extends Step<E>[],
        Result extends Response,
    >(
        path: Path,
        ...steps: [
            ...Steps,
            (
                context: ApiContext<E, ValidationMap<Steps, 'output'>>,
                next: Next,
            ) => MaybePromise<Result>,
        ]
    ) {
        const handler: RouteHandler = async (request, routeContext) => {
            const context = new ApiContext<E, ValidationMap<Steps, 'output'>>(
                request,
                await routeContext?.params,
            );
            let current = -1;
            const dispatch = async (index: number): Promise<void> => {
                if (index <= current)
                    throw new Error('next() called more than once');
                current = index;
                const step = steps[index];
                if (!step) return;
                if (typeof step !== 'function') return dispatch(index + 1);
                const response = await step(context, () => dispatch(index + 1));
                if (response) context.res = response;
            };
            try {
                await dispatch(0);
            } catch (error) {
                if (error instanceof InvalidCursorError) {
                    context.res = context.json(
                        { error: error.message, code: 'INVALID_CURSOR' },
                        400,
                    );
                } else {
                    onError(error, path);
                    context.res = context.text('Internal Server Error', 500);
                }
            }
            return context.finish();
        };
        const definition = {
            path,
            handler,
            documentation: steps.find(
                (step): step is ApiDescription => typeof step !== 'function',
            )?.description,
            validation: steps.flatMap((step) =>
                typeof step === 'function' && 'validation' in step
                    ? [step.validation as ApiRoute['validation'][number]]
                    : [],
            ),
        };
        const contract = definition as typeof definition & {
            readonly [endpointContract]: EndpointResponse<Result> & {
                input: RouteInput<Path, ValidationMap<Steps, 'input'>>;
            };
        };
        return Object.assign(contract, {
            request: (target: string | Request, init?: RequestInit) => {
                const request =
                    typeof target === 'string'
                        ? new Request(new URL(target, 'http://localhost'), init)
                        : target;
                if (request.method === 'OPTIONS')
                    return Promise.resolve(apiOptions(request));
                const params = matchApiRoute(
                    path,
                    new URL(request.url).pathname,
                );
                return params
                    ? handler(request, { params: Promise.resolve(params) })
                    : Promise.resolve(apiNotFound(request));
            },
        });
    };
}

export function matchApiRoute(pattern: string, pathname: string) {
    const expected = pattern.slice(1).split('/');
    const actual = pathname.slice(1).split('/');
    const params: ParsedParams = {};
    for (const [index, segment] of expected.entries()) {
        const value = actual[index];
        if (segment.startsWith(':')) {
            if (!value) return undefined;
            const name = segment.slice(1);
            if (name.endsWith('{.+}')) {
                params[name.slice(0, -4)] = actual
                    .slice(index)
                    .map(decodeURIComponent)
                    .join('/');
                return params;
            }
            params[name] = decodeURIComponent(value);
        } else if (value !== segment) return undefined;
    }
    return actual.length === expected.length ? params : undefined;
}
