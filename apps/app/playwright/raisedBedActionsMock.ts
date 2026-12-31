export async function mergeRaisedBedsAction(
    _state: unknown,
    formData: FormData,
) {
    const response = await fetch('/merge-raised-beds-test-action', {
        method: 'POST',
        body: JSON.stringify([...formData]),
    });
    return response.json();
}

export async function abandonRaisedBedDueToInactivityAction() {
    throw new Error('Unexpected abandonment');
}

export async function setRaisedBedPhysicalId(
    raisedBedId: number,
    physicalId: string | null,
) {
    const response = await fetch('/raised-bed-id-test-action', {
        method: 'POST',
        body: JSON.stringify([raisedBedId, physicalId]),
    });
    if (!response.ok) {
        throw new Error('The server refused the id.');
    }
}
