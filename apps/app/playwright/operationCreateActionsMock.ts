async function sendCreateForm(formData: FormData) {
    const response = await fetch('/create-operation-test-action', {
        method: 'POST',
        body: JSON.stringify([...formData]),
    });
    return response.json();
}

export const createOperationAction = sendCreateForm;

export async function bulkCreateOperationsAction(
    _state: unknown,
    formData: FormData,
) {
    return sendCreateForm(formData);
}

export async function getEntities() {
    return [
        {
            id: 7,
            information: { label: 'Zalijevanje' },
            attributes: { application: 'farm' },
        },
    ];
}

export async function getGardenRaisedBeds() {
    return [{ id: 50, name: 'Gredica 50', status: 'approved' }];
}

export async function getRaisedBedFields() {
    return [{ id: 500, positionIndex: 0 }];
}
