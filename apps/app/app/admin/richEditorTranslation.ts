import type { Translation } from '@mdxeditor/editor';

const labels: Record<string, string> = {
    'toolbar.blockTypes.paragraph': 'Tekst',
    'toolbar.blockTypes.heading': 'Naslov {{level}}',
    'toolbar.blockTypes.quote': 'Citat',
    'toolbar.blockTypeSelect.selectBlockTypeTooltip': 'Vrsta bloka',
    'toolbar.blockTypeSelect.placeholder': 'Vrsta bloka',
    'toolbar.link': 'Poveznica',
    'toolbar.image': 'Umetni sliku',
    'toolbar.table': 'Umetni tablicu',
    'toolbar.thematicBreak': 'Umetni razdjelnik',
    'toolbar.bold': 'Podebljano',
    'toolbar.removeBold': 'Ukloni podebljanje',
    'toolbar.underline': 'Podcrtano',
    'toolbar.removeUnderline': 'Ukloni podcrtavanje',
    'toolbar.italic': 'Kurziv',
    'toolbar.removeItalic': 'Ukloni kurziv',
    'toolbar.inlineCode': 'Kôd',
    'toolbar.removeInlineCode': 'Ukloni oblikovanje kôda',
    'toolbar.bulletedList': 'Popis s oznakama',
    'toolbar.numberedList': 'Numerirani popis',
    'toolbar.checkList': 'Kontrolni popis',
    'dialogControls.cancel': 'Odustani',
    'dialogControls.save': 'Spremi',
    'createLink.urlPlaceholder': 'Zalijepite poveznicu',
    'createLink.text': 'Tekst poveznice',
    'createLink.textTooltip': 'Tekst prikazan umjesto adrese',
    'createLink.title': 'Naslov poveznice',
    'createLink.titleTooltip': 'Naslov pri prelasku pokazivačem',
    'createLink.saveTooltip': 'Spremi poveznicu',
    'createLink.cancelTooltip': 'Odustani',
    'linkPreview.edit': 'Uredi poveznicu',
    'linkPreview.copyToClipboard': 'Kopiraj poveznicu',
    'linkPreview.copied': 'Kopirano',
    'linkPreview.remove': 'Ukloni poveznicu',
    'uploadImage.dialogTitle': 'Dodaj sliku',
    'uploadImage.dialogDescription':
        'Prenesite sliku ili odaberite postojeću sliku iz prostora.',
    'uploadImage.uploadInstructions': 'Prenesite sliku s uređaja',
    'uploadImage.addViaUrlInstructions':
        'Ili zalijepite putanju privatne slike',
    'uploadImage.autoCompletePlaceholder': 'Putanja slike u prostoru',
    'uploadImage.alt': 'Opis slike',
    'uploadImage.title': 'Naslov',
    'uploadImage.uploading': 'Prijenos slike…',
    'uploadImage.uploadError': 'Prijenos slike nije uspio.',
    'imageEditor.deleteImage': 'Ukloni sliku',
    'imageEditor.editImage': 'Uredi sliku',
    'table.deleteTable': 'Izbriši tablicu',
    'table.columnMenu': 'Stupac',
    'table.rowMenu': 'Redak',
    'table.textAlignment': 'Poravnanje teksta',
    'table.alignLeft': 'Lijevo',
    'table.alignCenter': 'Sredina',
    'table.alignRight': 'Desno',
    'table.insertColumnLeft': 'Umetni stupac lijevo',
    'table.insertColumnRight': 'Umetni stupac desno',
    'table.insertRowAbove': 'Umetni redak iznad',
    'table.insertRowBelow': 'Umetni redak ispod',
    'table.deleteColumn': 'Izbriši stupac',
    'table.deleteRow': 'Izbriši redak',
    'toolbar.undo': 'Poništi',
    'toolbar.redo': 'Ponovi',
};

export function richEditorTranslation(contentLabel: string): Translation {
    return (key, fallback, values) => {
        if (key === 'contentArea.editableMarkdown') return contentLabel;
        return (labels[key] ?? fallback).replace(/{{(\w+)}}/g, (_, name) =>
            String(values?.[name] ?? ''),
        );
    };
}
