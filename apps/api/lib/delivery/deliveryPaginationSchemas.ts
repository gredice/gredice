const integer = { type: 'integer' };
const text = { type: 'string' };
const boolean = { type: 'boolean' };
const dateTime = { ...text, format: 'date-time' };
const nullValue = { type: 'null' };

function nullable(schema: object) {
    return { anyOf: [schema, nullValue] };
}

function object(properties: Record<string, object>) {
    return { type: 'object', required: Object.keys(properties), properties };
}

const street = {
    street1: text,
    street2: nullable(text),
    city: text,
    postalCode: text,
    countryCode: text,
};
const pickupLocation = { id: integer, name: text, ...street };
const customerAddress = { id: integer, label: text, ...street };
const slotTime = { id: integer, startAt: dateTime, endAt: dateTime };

export const deliveryAddressListItemSchema = object({
    ...customerAddress,
    accountId: text,
    contactName: text,
    phone: text,
    isDefault: boolean,
    deletedAt: nullable(dateTime),
    createdAt: dateTime,
    updatedAt: dateTime,
});

export const pickupLocationListItemSchema = object({
    ...pickupLocation,
    isActive: boolean,
    createdAt: dateTime,
    updatedAt: dateTime,
});

export const timeSlotListItemSchema = object({
    ...slotTime,
    locationId: integer,
    type: { ...text, enum: ['delivery', 'pickup'] },
    status: { ...text, enum: ['scheduled', 'closed', 'archived'] },
    closesAt: nullable(dateTime),
    effectiveClosesAt: dateTime,
    createdAt: dateTime,
    updatedAt: dateTime,
    location: pickupLocationListItemSchema,
});

const image = nullable(object({ cover: object({ url: text }) }));
const requestCommon = object({
    id: text,
    operationId: integer,
    state: text,
    createdAt: dateTime,
    slot: nullable(object(slotTime)),
    operationData: nullable(
        object({
            information: object({
                name: nullable(text),
                label: nullable(text),
            }),
            image,
        }),
    ),
    plantSort: nullable(
        object({
            information: object({ name: nullable(text) }),
            image,
        }),
    ),
    raisedBed: nullable(object({ name: text, physicalId: nullable(text) })),
    raisedBedField: nullable(object({ positionIndex: integer })),
    trace: nullable(object({ publicPath: text })),
});

const requestOptional = {
    requestNotes: text,
    cancelReason: text,
};

export const deliveryRequestListItemSchema = {
    oneOf: [
        {
            ...requestCommon,
            required: [...requestCommon.required, 'mode', 'address'],
            properties: {
                ...requestCommon.properties,
                ...requestOptional,
                mode: { const: 'delivery' },
                address: nullable(object(customerAddress)),
                customerHandoffReceipt: object({
                    fulfilledAt: dateTime,
                    verification: {
                        ...text,
                        enum: [
                            'verified',
                            'no-label',
                            'skipped',
                            'not-recorded',
                        ],
                    },
                }),
            },
        },
        {
            ...requestCommon,
            required: [...requestCommon.required, 'mode', 'location'],
            properties: {
                ...requestCommon.properties,
                ...requestOptional,
                mode: { const: 'pickup' },
                location: nullable(object(pickupLocation)),
            },
        },
    ],
};
