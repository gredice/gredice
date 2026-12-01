// Chunky wooden planks around dark soil, so the cream and candy field tiles
// stand out on it.
const horizontalPlankClassName =
    'absolute right-0 left-0 z-10 h-3 rounded-[0.45rem] border border-[#5b341d] bg-[repeating-linear-gradient(90deg,#a06c4b_0,#a06c4b_20px,#82533a_21px,#82533a_23px)] shadow-[inset_0_1px_0_rgb(255_255_255_/_0.22),0_2px_4px_rgb(48_25_12_/_0.35)]';
const verticalPlankClassName =
    'absolute top-0 bottom-0 w-3 rounded-[0.45rem] border border-[#5b341d] bg-[repeating-linear-gradient(180deg,#a06c4b_0,#a06c4b_20px,#82533a_21px,#82533a_23px)] shadow-[inset_1px_0_0_rgb(255_255_255_/_0.18),0_2px_4px_rgb(48_25_12_/_0.3)]';

export function RaisedBed2DPlaceholder() {
    return (
        <div
            aria-hidden="true"
            data-raised-bed-2d-placeholder
            className="pointer-events-none absolute -inset-3 z-0 drop-shadow-[0_10px_12px_rgb(48_25_12_/_0.24)]"
        >
            <div
                data-raised-bed-soil
                className="absolute inset-2.5 rounded-[0.6rem] border border-[#2e1d15]/70 bg-[radial-gradient(circle_at_28%_22%,#6e4c38_0_1px,transparent_1.5px),radial-gradient(circle_at_70%_65%,#33221a_0_1px,transparent_1.5px),radial-gradient(circle_at_50%_20%,#5a3d2d_0,#3f2a20_75%)] bg-[size:15px_17px,19px_21px,auto] shadow-[inset_0_6px_14px_rgb(0_0_0_/_0.35)]"
            />
            <div
                data-raised-bed-plank="top"
                className={`${horizontalPlankClassName} top-0`}
            />
            <div
                data-raised-bed-plank="right"
                className={`${verticalPlankClassName} right-0`}
            />
            <div
                data-raised-bed-plank="bottom"
                className={`${horizontalPlankClassName} bottom-0`}
            />
            <div
                data-raised-bed-plank="left"
                className={`${verticalPlankClassName} left-0`}
            />
        </div>
    );
}
