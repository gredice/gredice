import { useState } from 'react';
import { UnsavedChangesGuard } from '../components/shared/UnsavedChangesGuard';

const answer = () => new Promise((resolve) => setTimeout(resolve, 50));

/**
 * A saved record, a quick form that changes one of its saved values, and a
 * dialog that puts a picture into the record.
 */
export function RefreshedFormHarness({
    dialogRole = 'dialog',
}: {
    dialogRole?: 'alertdialog' | 'dialog';
}) {
    const [quantity, setQuantity] = useState('5');
    const [picture, setPicture] = useState('');

    return (
        <main>
            <form>
                <UnsavedChangesGuard />
                <label>
                    Količina
                    <input
                        key={quantity}
                        name="quantity"
                        defaultValue={quantity}
                    />
                </label>
                <label>
                    Bilješke
                    <input name="notes" />
                </label>
                <input type="hidden" name="picture" value={picture} />
                <output>{picture || 'bez slike'}</output>
            </form>
            <form
                action={async (data) => {
                    await answer();
                    setQuantity(String(data.get('change')));
                }}
            >
                <label>
                    Promjena
                    <input name="change" />
                </label>
                <button type="submit">Dodaj događaj</button>
            </form>
            <div role={dialogRole}>
                <form
                    action={async () => {
                        await answer();
                        setPicture('mrkva.jpg');
                    }}
                >
                    <button type="submit">Umetni sliku</button>
                </form>
            </div>
            <a href="/admin/inventory">Zalihe</a>
        </main>
    );
}
