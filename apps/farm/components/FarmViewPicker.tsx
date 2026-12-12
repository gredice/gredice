'use client';

import {
    Calendar,
    Check,
    Down,
    FileText,
    Inbox,
    LayoutGrid,
    LayoutList,
    ListTodo,
    Mail,
    Printer,
    ShoppingCart,
    Sprout,
} from '@gredice/ui/icons';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from '@gredice/ui/Menu';
import { cx } from '@gredice/ui/utils';

const icons = {
    grid: LayoutGrid,
    list: LayoutList,
    tasks: ListTodo,
    sprout: Sprout,
    clipboard: FileText,
    mail: Mail,
    inbox: Inbox,
    tags: Printer,
    basket: ShoppingCart,
    calendar: Calendar,
};

export function FarmViewPicker<T extends string>({
    className,
    label = 'Prikaz',
    options,
    value,
    onValueChange,
}: {
    className?: string;
    label?: string;
    options: readonly { value: T; label: string; icon: keyof typeof icons }[];
    value: T;
    onValueChange: (value: T) => void;
}) {
    const current = options.find((option) => option.value === value);
    const Icon = icons[current?.icon ?? 'list'];
    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                aria-label={current ? `${label} – ${current.label}` : label}
                className={cx('farm-action min-w-0 px-2.5', className)}
            >
                <Icon aria-hidden className="size-4 shrink-0" />
                <span className="truncate">{current?.label ?? label}</span>
                <Down aria-hidden className="size-3.5 shrink-0" />
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                className="min-w-44 rounded-xl p-1.5"
            >
                <DropdownMenuRadioGroup
                    aria-label={label}
                    value={value}
                    onValueChange={(selected) => {
                        const option = options.find(
                            (item) => item.value === selected,
                        );
                        if (option) onValueChange(option.value);
                    }}
                >
                    {options.map((option) => {
                        const OptionIcon = icons[option.icon];
                        return (
                            <DropdownMenuRadioItem
                                key={option.value}
                                closeOnClick
                                value={option.value}
                                className="min-h-11 gap-2 rounded-lg px-3 data-[checked]:bg-primary/10 data-[checked]:text-primary"
                            >
                                <OptionIcon aria-hidden className="size-4" />
                                <span className="flex-1">{option.label}</span>
                                {value === option.value && (
                                    <Check aria-hidden className="size-4" />
                                )}
                            </DropdownMenuRadioItem>
                        );
                    })}
                </DropdownMenuRadioGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
