'use client';

import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import { AnimatePresence, motion } from 'framer-motion';
import {
    EButtonSize,
    EButtonType,
    EBadgeSize,
    EBadgeType,
    ESize,
    EVariantLabel,
    IconComponentsEnum,
} from '@/Enum/Enum';
import {
    ITable,
    ITableAction,
    ITableCell,
    ITableColumnFlat,
    ITableSortConfig,
    TMobileColumnLayout,
    TSortDirection,
    TTableSortDirection,
} from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';
import Label from '@/components/Primitives/Label/Label';
import Icon from '@/components/Primitives/Icon/Icon';
import Div from '@/components/Primitives/Div/Div';
import Badge from '@/components/Primitives/Badge/Badge';
import Button from '@/components/Primitives/Button/Button';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import RefreshOverlay from '@/components/Primitives/RefreshOverlay/RefreshOverlay';
import Input from '@/components/Primitives/Input/Input';
import { useExistingPage } from '@/hooks/useExistingPage';
import { useFailedLoads } from '@/hooks/useFailedLoads';

// ─── Cell ─────────────────────────────────────────────────────────────────────

const TableCell = ({
    mainText,
    supportingText,
    leftChildren,
    rightChildren,
    cellClassName,
    wrap,
}: ITableCell) => (
    <div className={twMerge('flex min-w-0 items-center gap-2.5 px-4 py-3', cellClassName)}>
        {leftChildren && <div className="flex shrink-0 items-center">{leftChildren}</div>}

        {(mainText || supportingText) && (
            <div className="flex min-w-0 flex-col gap-0.5">
                {mainText && (
                    <Label
                        color="text-gray-900"
                        className={wrap ? 'whitespace-normal break-words' : 'truncate'}
                        variant={EVariantLabel.bodySmall}
                    >
                        {mainText}
                    </Label>
                )}
                {supportingText && (
                    <Label color="text-gray-500" className="truncate" variant={EVariantLabel.hint}>
                        {supportingText}
                    </Label>
                )}
            </div>
        )}

        {rightChildren && (
            <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">{rightChildren}</div>
        )}
    </div>
);

TableCell.displayName = 'TableCell';

function isTableCell(node: React.ReactNode): boolean {
    return React.isValidElement(node) && (node.type as { displayName?: string })?.displayName === 'TableCell';
}

const NUMERIC_CELL_CLASS = 'justify-end text-end';

function renderCellContent<TRow>(
    col: ITableColumnFlat<TRow>,
    rawValue: unknown,
    row: TRow,
): React.ReactNode {
    const alignClass = col.numeric ? NUMERIC_CELL_CLASS : undefined;

    if (!col.render) {
        return <TableCell mainText={rawValue != null ? String(rawValue) : undefined} cellClassName={alignClass} />;
    }

    const rendered = col.render(rawValue, row);
    if (!isTableCell(rendered)) {
        return <TableCell rightChildren={rendered} cellClassName={alignClass} />;
    }
    if (!alignClass) return rendered;

    const cell = rendered as React.ReactElement<ITableCell>;
    return React.cloneElement(cell, { cellClassName: twMerge(alignClass, cell.props.cellClassName) });
}

function getRowKey<TRow>(row: TRow, index: number): string {
    const id = (row as { id?: string | number }).id;
    return id != null ? String(id) : `row-${index}`;
}

// ─── Column header ────────────────────────────────────────────────────────────

interface ITableColumnHeaderProps {
    keyCol: string;
    label: string;
    sortable?: boolean;
    currentSortDirection: TSortDirection;
    onSort: (key: string) => void;
    width?: string;
    headerClassName?: string;
    numeric?: boolean;
    mobile?: TMobileColumnLayout;
}

function getSortIconName(direction: TSortDirection): IconComponentsEnum {
    if (direction === 'asc') return IconComponentsEnum.arrowUp;
    if (direction === 'desc') return IconComponentsEnum.arrowDown;
    return IconComponentsEnum.arrowUp;
}

function getAriaSort(direction: TSortDirection): React.AriaAttributes['aria-sort'] {
    if (direction === 'asc') return 'ascending';
    if (direction === 'desc') return 'descending';
    return undefined;
}

const TableColumnHeader = ({
    keyCol,
    label,
    sortable = false,
    currentSortDirection,
    onSort,
    width,
    headerClassName,
    numeric,
}: ITableColumnHeaderProps) => {
    const isSorted = Boolean(currentSortDirection);

    const labelNode = (
        <Label
            color={isSorted ? 'text-primary-700' : 'text-gray-500'}
            className={twMerge(isSorted && 'font-semibold!')}
            variant={EVariantLabel.overline}
        >
            {label}
        </Label>
    );

    return (
        <th
            scope="col"
            style={width ? { width } : undefined}
            aria-sort={sortable ? getAriaSort(currentSortDirection) : undefined}
            className={twMerge(
                'sticky top-0 z-10 border-b border-gray-100 bg-gray-25 px-4 py-3 text-start',
                numeric && 'text-end',
                headerClassName,
            )}
        >
            {sortable ? (
                <button
                    type="button"
                    onClick={() => onSort(keyCol)}
                    className={twMerge(
                        'group inline-flex min-h-8 max-w-full items-center gap-1 rounded-md px-1 py-1 transition-colors',
                        numeric && 'flex-row-reverse',
                        'hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40',
                    )}
                >
                    {labelNode}
                    <Icon
                        name={getSortIconName(currentSortDirection)}
                        size={ESize.xs}
                        color={isSorted ? 'text-primary-600' : 'text-gray-300'}
                        className={twMerge(
                            'shrink-0 transition-opacity',
                            !isSorted && 'opacity-0 group-hover:opacity-100',
                        )}
                    />
                </button>
            ) : (
                labelNode
            )}
        </th>
    );
};

// ─── Row ──────────────────────────────────────────────────────────────────────

interface ITableRowProps<TRow> {
    row: TRow;
    rowIndex: number;
    columns: ITableColumnFlat<TRow>[];
    actionSlot?: React.ReactNode;
    onClickRow?: (row: TRow, index: number) => void;
    className?: string;
}

const TableRow = <TRow,>({
    row,
    rowIndex,
    columns,
    actionSlot,
    onClickRow,
    className,
}: ITableRowProps<TRow>) => (
    <tr
        onClick={() => onClickRow?.(row, rowIndex)}
        // A clickable row opens with the keyboard too; controls inside it keep their own keys.
        tabIndex={onClickRow ? 0 : undefined}
        onKeyDown={
            onClickRow
                ? (event) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key !== 'Enter' && event.key !== ' ') return;
                      event.preventDefault();
                      onClickRow(row, rowIndex);
                  }
                : undefined
        }
        className={twMerge(
            'border-b border-gray-100 transition-colors last:border-b-0',
            onClickRow
                ? 'cursor-pointer hover:bg-primary-10 focus-visible:bg-primary-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-500'
                : 'hover:bg-gray-25',
            className,
        )}
    >
        {columns.map((col) => {
            const rawValue = (row as Record<string, unknown>)[col.key];

            return (
                <td
                    key={col.key}
                    style={col.width ? { width: col.width } : undefined}
                    className={twMerge('align-middle', col.cellClassName)}
                >
                    {renderCellContent(col, rawValue, row)}
                </td>
            );
        })}

        {actionSlot !== undefined && (
            <td className="w-14 align-middle px-3 py-2 text-end">{actionSlot}</td>
        )}
    </tr>
);

// ─── Action menu ──────────────────────────────────────────────────────────────

interface ITableActionMenuProps<TRow> {
    actions: ITable<TRow>['actions'];
    row: TRow;
    rowIndex: number;
    busy?: boolean;
}

const actionIconButtonClass = twMerge(
    'inline-flex size-11 cursor-pointer items-center justify-center rounded-lg sm:size-8',
    'text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40',
);

const TableActionMenu = <TRow,>({ actions = [], row, rowIndex, busy = false }: ITableActionMenuProps<TRow>) => {
    const tCommon = useTranslations('common');
    const triggerRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState(false);
    const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});

    const visibleActions = actions.filter((action) => !action.isVisible || action.isVisible(row));

    useLayoutEffect(() => {
        if (!open || !triggerRef.current) return;

        const menuWidth = 176;
        const gap = 4;
        const viewportPadding = 8;
        const estimatedItemHeight = 40;

        const updatePosition = () => {
            const trigger = triggerRef.current;
            if (!trigger) return;

            const rect = trigger.getBoundingClientRect();
            const menuHeight =
                menuRef.current?.offsetHeight ??
                visibleActions.length * estimatedItemHeight + gap * 2;

            let top = rect.bottom + gap;
            if (top + menuHeight > window.innerHeight - viewportPadding) {
                top = rect.top - menuHeight - gap;
            }
            top = Math.max(
                viewportPadding,
                Math.min(top, window.innerHeight - menuHeight - viewportPadding),
            );

            const left = Math.min(
                Math.max(viewportPadding, rect.right - menuWidth),
                window.innerWidth - menuWidth - viewportPadding,
            );

            setMenuStyle({
                position: 'fixed',
                top,
                left,
                zIndex: 10050,
            });
        };

        updatePosition();
        const frameId = requestAnimationFrame(updatePosition);

        const onPointerDown = (event: MouseEvent) => {
            const target = event.target as Node;
            if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
            setOpen(false);
        };

        const onScrollOrResize = () => setOpen(false);

        document.addEventListener('mousedown', onPointerDown);
        window.addEventListener('resize', onScrollOrResize);
        window.addEventListener('scroll', onScrollOrResize, true);

        const items = () => Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' || event.key === 'Tab') {
                if (event.key === 'Escape') event.preventDefault();
                setOpen(false);
                triggerRef.current?.focus();
                return;
            }
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
            event.preventDefault();
            const list = items();
            const current = list.indexOf(document.activeElement as HTMLButtonElement);
            const step = event.key === 'ArrowDown' ? 1 : -1;
            list[current < 0 ? 0 : (current + step + list.length) % list.length]?.focus();
        };
        document.addEventListener('keydown', onKeyDown);
        // After the menu has been positioned.
        const focusFrame = requestAnimationFrame(() => items()[0]?.focus({ preventScroll: true }));

        return () => {
            cancelAnimationFrame(focusFrame);
            document.removeEventListener('keydown', onKeyDown);
            cancelAnimationFrame(frameId);
            document.removeEventListener('mousedown', onPointerDown);
            window.removeEventListener('resize', onScrollOrResize);
            window.removeEventListener('scroll', onScrollOrResize, true);
        };
    }, [open, visibleActions.length]);

    if (busy) {
        return (
            <span role="status" className="inline-flex size-11 items-center justify-center sm:size-8">
                <Spinner size={ESize.sm} color="text-primary-500" />
                <span className="sr-only">{tCommon('loading')}</span>
            </span>
        );
    }

    if (visibleActions.length === 0) return null;

    if (visibleActions.length === 1) {
        const action = visibleActions[0] as ITableAction<TRow>;
        return (
            <Div onClick={(e) => e.stopPropagation()} className="inline-flex justify-end">
                <button
                    type="button"
                    aria-label={action.label}
                    className={actionIconButtonClass}
                    onClick={(e) => {
                        e.stopPropagation();
                        action.onClick(row, rowIndex);
                    }}
                >
                    <Icon
                        name={action.iconName ?? IconComponentsEnum.edit}
                        size={ESize.sm}
                        color="text-gray-500"
                    />
                </button>
            </Div>
        );
    }

    return (
        <Div onClick={(e) => e.stopPropagation()} className="inline-flex justify-end">
            <button
                ref={triggerRef}
                type="button"
                aria-label={tCommon('actions')}
                aria-expanded={open}
                aria-haspopup="menu"
                className={twMerge(actionIconButtonClass, open && 'bg-gray-100 text-gray-800')}
                onClick={(e) => {
                    e.stopPropagation();
                    setOpen((prev) => !prev);
                }}
            >
                <Icon name={IconComponentsEnum.moreHorizontal} size={ESize.sm} color="text-gray-500" />
            </button>

            {open &&
                createPortal(
                    <div
                        ref={menuRef}
                        role="menu"
                        data-floating
                        style={menuStyle}
                        className="min-w-44 max-w-[calc(100vw-1rem)] rounded-xl border border-gray-200 bg-white py-1 shadow-lg"
                    >
                        {visibleActions.map((action, index) => (
                            <button
                                key={`${action.label}-${index}`}
                                type="button"
                                role="menuitem"
                                className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-start transition-colors hover:bg-gray-50 sm:min-h-0"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setOpen(false);
                                    action.onClick(row, rowIndex);
                                }}
                            >
                                {action.iconName && (
                                    <Icon name={action.iconName} size={ESize.sm} color="text-gray-500" />
                                )}
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-800">
                                    {action.label}
                                </Label>
                            </button>
                        ))}
                    </div>,
                    document.body,
                )}
        </Div>
    );
};

// ─── Search bar ───────────────────────────────────────────────────────────────

interface ITableSearchBarProps {
    searchValue: string;
    onSearchChange: (value: string) => void;
    onClickFilter?: () => void;
    primaryAction?: React.ReactNode;
    filterTags?: string[];
    onRemoveTag?: (tag: string) => void;
    onReset?: () => void;
    placeholder?: string;
    className?: string;
    onAddTag?: (tag: string) => void;
    clearSearchOnAddTag?: boolean;
}

const TableSearchBar = ({
    searchValue,
    onSearchChange,
    onClickFilter,
    primaryAction,
    filterTags = [],
    onRemoveTag,
    onReset,
    onAddTag,
    clearSearchOnAddTag,
    placeholder,
    className,
}: ITableSearchBarProps) => {
    const tCommon = useTranslations('common');

    return (
        <div className={twMerge('flex flex-col gap-3', className)}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <Input
                    id="table-search"
                    value={searchValue}
                    onChange={(e) => onSearchChange(e.target.value)}
                    aria-label={placeholder ?? tCommon('search')}
                    placeholder={placeholder ?? tCommon('search')}
                    leftIcon={IconComponentsEnum.search}
                    rightIcon={
                        onClickFilter ? IconComponentsEnum.filter : searchValue ? IconComponentsEnum.close : undefined
                    }
                    rightIconLabel={tCommon(onClickFilter ? 'filters' : 'clearSearch')}
                    onRightIconClick={onClickFilter ?? (() => onSearchChange(''))}
                    containerClassName="min-w-0 flex-1"
                    onKeyDown={(e) => {
                        if (e.key !== 'Enter') return;
                        e.preventDefault();
                        const trimmed = searchValue.trim();
                        // Without search tags the text is the search itself: Enter leaves it alone.
                        if (!trimmed || !onAddTag) return;
                        onAddTag(trimmed);
                        if (clearSearchOnAddTag !== false) onSearchChange('');
                    }}
                />

                {primaryAction && (
                    <div className="w-full shrink-0 sm:w-auto [&>div]:flex-wrap [&_button]:w-full sm:[&_button]:w-auto">
                        {primaryAction}
                    </div>
                )}
            </div>

            {filterTags.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                    {filterTags.map((tag) => (
                        <Badge
                            key={tag}
                            id={`table-filter-${tag}`}
                            text={tag}
                            type={EBadgeType.revprimary}
                            size={EBadgeSize.tiny}
                            isDismissible={Boolean(onRemoveTag)}
                            onDismiss={() => onRemoveTag?.(tag)}
                        />
                    ))}
                    {onReset && (
                        <Button
                            id="button-reset"
                            type={EButtonType.secondary}
                            size={EButtonSize.small}
                            text={tCommon('reset')}
                            icon={{ name: IconComponentsEnum.close, color: 'text-gray-500', size: ESize.sm }}
                            iconPosition="right"
                            onClick={onReset}
                        />
                    )}
                </div>
            )}
        </div>
    );
};

// ─── First load ───────────────────────────────────────────────────────────────

/** Grey lines in the shape of the rows to come, so the page does not jump when they arrive. */
const TableSkeleton = ({ rows, columns }: { rows: number; columns: number }) => {
    const tCommon = useTranslations('common');
    return (
        <div role="status">
            <span className="sr-only">{tCommon('loading')}</span>
            {Array.from({ length: rows }, (_, row) => (
                <div key={row} className="flex items-center gap-6 border-b border-gray-100 px-4 py-4 last:border-b-0">
                    {Array.from({ length: Math.min(columns, 6) }, (_, column) => (
                        <Skeleton
                            key={column}
                            className={twMerge('h-4 flex-1', column === 0 && 'flex-[2]', column > 1 && 'hidden laptop:inline-block')}
                        />
                    ))}
                </div>
            ))}
        </div>
    );
};

// ─── Pagination ───────────────────────────────────────────────────────────────

type PageItem = number | 'ellipsis';

function range(start: number, end: number): number[] {
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

function getPageItems(page: number, totalPages: number): PageItem[] {
    if (totalPages <= 7) return range(1, totalPages);

    const siblingCount = 1;

    if (page <= 3 + siblingCount) {
        return [...range(1, 4 + siblingCount), 'ellipsis', totalPages];
    }

    if (page >= totalPages - (2 + siblingCount)) {
        return [1, 'ellipsis', ...range(totalPages - (3 + siblingCount), totalPages)];
    }

    return [1, 'ellipsis', ...range(page - siblingCount, page + siblingCount), 'ellipsis', totalPages];
}

const navButtonClass =
    'inline-flex h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-lg px-2 text-gray-600 sm:h-8 sm:min-w-0 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent';

const pageButtonClass = (isActive: boolean) =>
    twMerge(
        'inline-flex size-8 cursor-pointer items-center justify-center rounded-lg transition-colors',
        isActive ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-100',
    );

interface ITablePaginationProps {
    page: number;
    totalPages: number;
    totalRows?: number;
    pageSize?: number;
    onChange: (page: number) => void;
    labelPrev?: string;
    labelNext?: string;
    className?: string;
}

const TablePagination = ({
    page,
    totalPages,
    totalRows,
    pageSize = 10,
    onChange,
    labelPrev,
    labelNext,
    className,
}: ITablePaginationProps) => {
    const tCommon = useTranslations('common');
    const pageItems = getPageItems(page, totalPages);
    const hasRange = totalRows != null && totalRows > 0;
    const rangeStart = hasRange ? (page - 1) * pageSize + 1 : 0;
    const rangeEnd = hasRange ? Math.min(page * pageSize, totalRows) : 0;
    const prevLabel = labelPrev ?? tCommon('previous');
    const nextLabel = labelNext ?? tCommon('next');

    return (
        <div
            className={twMerge(
                'flex flex-col gap-3 border-t border-gray-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5',
                className,
            )}
        >
            <Label variant={EVariantLabel.hint} color="text-gray-500" className="shrink-0">
                {hasRange
                    ? tCommon('showingRange', { from: rangeStart, to: rangeEnd, total: totalRows })
                    : tCommon('pageOf', { page, totalPages })}
            </Label>

            <nav
                className="flex flex-wrap items-center justify-center gap-0.5 sm:justify-end"
                aria-label={tCommon('paginationAria')}
            >
                <button
                    type="button"
                    id="table-pagination-prev"
                    className={navButtonClass}
                    disabled={page === 1}
                    onClick={() => onChange(page - 1)}
                    aria-label={prevLabel}
                >
                    <Icon name={IconComponentsEnum.chevronLeft} size={ESize.sm} color="text-gray-500" className="rtl:-scale-x-100" />
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-600" className="hidden sm:inline">
                        {prevLabel}
                    </Label>
                </button>

                <div className="hidden items-center gap-0.5 px-1 sm:flex">
                    {pageItems.map((item, index) =>
                        item === 'ellipsis' ? (
                            <span
                                key={`ellipsis-${String(pageItems[index - 1])}-${String(pageItems[index + 1])}`}
                                className="inline-flex size-8 items-center justify-center text-gray-400"
                                aria-hidden
                            >
                                …
                            </span>
                        ) : (
                            <button
                                key={item}
                                type="button"
                                id={`table-pagination-page-${item}`}
                                className={pageButtonClass(item === page)}
                                onClick={() => onChange(item)}
                                aria-label={tCommon('pageAria', { page: item })}
                                aria-current={item === page ? 'page' : undefined}
                            >
                                <Label
                                    variant={EVariantLabel.bodySmall}
                                    color={item === page ? 'text-white' : 'text-gray-600'}
                                >
                                    {item}
                                </Label>
                            </button>
                        ),
                    )}
                </div>

                <button
                    type="button"
                    id="table-pagination-next"
                    className={navButtonClass}
                    disabled={page === totalPages}
                    onClick={() => onChange(page + 1)}
                    aria-label={nextLabel}
                >
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-600" className="hidden sm:inline">
                        {nextLabel}
                    </Label>
                    <Icon name={IconComponentsEnum.chevronRight} size={ESize.sm} color="text-gray-500" className="rtl:-scale-x-100" />
                </button>
            </nav>
        </div>
    );
};

// ─── Mobile card row ──────────────────────────────────────────────────────────

const MobileTableRow = <TRow,>({
    row,
    rowIndex,
    columns,
    actions,
    busy,
    onClickRow,
    className,
    collapsible = true,
    defaultExpanded = false,
}: {
    row: TRow;
    rowIndex: number;
    columns: ITableColumnFlat<TRow>[];
    actions?: ITable<TRow>['actions'];
    busy?: boolean;
    onClickRow?: (row: TRow, index: number) => void;
    className?: string;
    /** Collapse secondary columns behind a "Show details" toggle (default true). */
    collapsible?: boolean;
    /** Start the details section expanded (default false). */
    defaultExpanded?: boolean;
}) => {
    const tCommon = useTranslations('common');
    const [expanded, setExpanded] = useState(defaultExpanded);

    // Primary columns that carry a column header (label). The `title` column, or else the
    // first of them, becomes the card's main title. The remaining ones are rendered as labeled
    // mini-fields so the attribute headings stay visible next to their values on mobile.
    const primaryLabeled = useMemo(
        () => columns.filter((col) => col.mobile === 'primary' && col.label.trim().length > 0),
        [columns],
    );

    const titleColumn = useMemo(() => {
        const named = columns.find((col) => col.mobile === 'title');
        if (named) return named;
        if (primaryLabeled.length > 0) return primaryLabeled[0];
        return columns.find((col) => col.mobile === 'primary') ?? columns[0];
    }, [columns, primaryLabeled]);

    // Unlabeled primary columns (e.g. bulk-selection checkboxes) are rendered as
    // standalone controls at the trailing edge — they must not occupy the title slot.
    const primaryAccessories = useMemo(
        () =>
            columns.filter(
                (col) =>
                    col.mobile === 'primary' &&
                    col.label.trim().length === 0 &&
                    col.key !== titleColumn?.key,
            ),
        [columns, titleColumn],
    );

    const miniFields = useMemo(
        () => primaryLabeled.filter((col) => col.key !== titleColumn?.key),
        [primaryLabeled, titleColumn],
    );

    const secondaryColumns = useMemo(() => {
        const primaryKeys = new Set(
            columns.filter((col) => col.mobile === 'primary').map((col) => col.key),
        );
        if (titleColumn) primaryKeys.add(titleColumn.key);
        return columns.filter((col) => !primaryKeys.has(col.key) && col.mobile !== 'hidden');
    }, [columns, titleColumn]);

    const renderValue = (col: ITableColumnFlat<TRow>) => {
        const rawValue = (row as Record<string, unknown>)[col.key];
        if (!col.render) {
            return (
                <TableCell
                    mainText={rawValue != null ? String(rawValue) : undefined}
                    cellClassName="px-0 py-0"
                />
            );
        }
        const rendered = col.render(rawValue, row);
        if (isTableCell(rendered)) {
            return React.cloneElement(rendered as React.ReactElement<ITableCell>, {
                cellClassName: twMerge(
                    'px-0 py-0',
                    (rendered as React.ReactElement<ITableCell>).props.cellClassName,
                ),
            });
        }
        return rendered;
    };

    const renderLabel = (label: string) => (
        <Label variant={EVariantLabel.overline} color="text-gray-500">
            {label}
        </Label>
    );

    const cardHeader = (
        <div className="flex min-w-0 flex-1 flex-col gap-3">
            {titleColumn && (
                <div className="flex min-w-0 flex-col gap-0.5">
                    {titleColumn.label && renderLabel(titleColumn.label)}
                    <div className="min-w-0">{renderValue(titleColumn)}</div>
                </div>
            )}

            {miniFields.length > 0 && (
                <dl className="grid grid-cols-1 gap-x-4 gap-y-3 min-[360px]:grid-cols-2 sm:grid-cols-3">
                    {miniFields.map((col) => (
                        <div key={col.key} className="flex min-w-0 flex-col gap-0.5">
                            <dt>{renderLabel(col.label)}</dt>
                            <dd className="min-w-0">{renderValue(col)}</dd>
                        </div>
                    ))}
                </dl>
            )}
        </div>
    );

    const details = (
        <div className="overflow-hidden rounded-xl border border-gray-100 bg-gray-25/70">
            <dl className="grid grid-cols-1 gap-x-4 gap-y-3 p-4 min-[360px]:grid-cols-2 sm:grid-cols-3">
                {secondaryColumns.map((col) => (
                    <div key={col.key} className="flex min-w-0 flex-col gap-1">
                        <dt>{renderLabel(col.label)}</dt>
                        <dd className="min-w-0">{renderValue(col)}</dd>
                    </div>
                ))}
            </dl>
        </div>
    );

    const hasDetails = secondaryColumns.length > 0;
    const canCollapse = collapsible && secondaryColumns.length > 2;

    return (
        <div className={twMerge('border-b border-gray-100 last:border-b-0', className)}>
            <div className="flex w-full items-start gap-3 px-4 py-4">
                {onClickRow ? (
                    <button
                        type="button"
                        className="flex min-w-0 flex-1 text-start transition-colors active:bg-primary-50/40"
                        onClick={() => onClickRow(row, rowIndex)}
                    >
                        {cardHeader}
                    </button>
                ) : (
                    cardHeader
                )}

                {(primaryAccessories.length > 0 || actions) && (
                    <div className="flex shrink-0 items-start gap-1">
                        {primaryAccessories.map((col, index) => (
                            <div key={col.key || `accessory-${index}`} className="flex items-center">
                                {renderValue(col)}
                            </div>
                        ))}
                        {actions && (
                            <TableActionMenu actions={actions} row={row} rowIndex={rowIndex} busy={busy} />
                        )}
                    </div>
                )}
            </div>

            {hasDetails && (
                <div className="px-4 pb-4">
                    {canCollapse ? (
                        <>
                            <button
                                type="button"
                                aria-expanded={expanded}
                                className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-md py-0.5 transition-colors sm:min-h-0 hover:text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
                                onClick={() => setExpanded((prev) => !prev)}
                            >
                                <Icon
                                    name={
                                        expanded
                                            ? IconComponentsEnum.chevronUp
                                            : IconComponentsEnum.chevronDown
                                    }
                                    size={ESize.sm}
                                    color="text-gray-400"
                                />
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-600">
                                    {tCommon(expanded ? 'hideDetails' : 'showDetails')}
                                </Label>
                            </button>
                            <AnimatePresence initial={false}>
                                {expanded && (
                                    <motion.div
                                        key="details"
                                        initial={{ height: 0, opacity: 0 }}
                                        animate={{ height: 'auto', opacity: 1 }}
                                        exit={{ height: 0, opacity: 0 }}
                                        transition={{ duration: 0.2, ease: 'easeInOut' }}
                                        className="overflow-hidden"
                                    >
                                        <div className="pt-3">{details}</div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </>
                    ) : (
                        details
                    )}
                </div>
            )}
        </div>
    );
};

// ─── Table ────────────────────────────────────────────────────────────────────

const OrganismTable = <TRow,>({
    columns,
    rows,
    searchable = true,
    searchValue: controlledSearch,
    onSearchChange: onControlledSearchChange,
    filterTags = [],
    onRemoveTag,
    onReset,
    primaryAction,
    placeholder,
    sortConfig: controlledSort,
    onSort: onControlledSort,
    pageSize = 10,
    page: controlledPage,
    totalRows: controlledTotalRows,
    onPageChange: onControlledPageChange,
    labelPrev,
    labelNext,
    onClickRow,
    onClickFilter,
    actions,
    footer,
    footerRow,
    isLoading = false,
    isRefreshing = false,
    isRowBusy,
    emptyMessage,
    className,
    tableClassName,
    footerClassName,
    onFilterRow,
    onAddTag,
    clearSearchOnAddTag,
    getRowClassName,
    mobileCollapsible = true,
    mobileDefaultExpanded = false,
}: ITable<TRow>) => {
    const tCommon = useTranslations('common');
    const [internalSearch, setInternalSearch] = useState('');
    const [internalSort, setInternalSort] = useState<ITableSortConfig | null>(null);
    const [internalPage, setInternalPage] = useState(1);

    const isServerSide = controlledPage !== undefined || controlledTotalRows !== undefined;
    const search = controlledSearch ?? internalSearch;
    const currentSort = controlledSort ?? internalSort;
    const requestedPage = controlledPage ?? internalPage;
    // An empty table must not say "no results" when the load failed.
    const { failed: loadFailed } = useFailedLoads();
    const resolvedEmptyMessage = loadFailed ? tCommon('loadFailed') : (emptyMessage ?? tCommon('noResults'));

    const flatColumns = useMemo(
        () =>
            columns.map((col) => {
                if (col.headerElement) {
                    const { headerElement } = col;
                    return {
                        key: headerElement.value,
                        label: headerElement.label,
                        sortable: headerElement.sortable,
                        width: headerElement.width,
                        render: headerElement.render,
                        cellClassName: headerElement.cellClassName,
                        headerClassName: headerElement.headerClassName,
                        numeric: headerElement.numeric,
                        searchable: headerElement.searchable,
                        mobile: headerElement.mobile,
                    };
                }
                return col as unknown as ITableColumnFlat<TRow>;
            }),
        [columns],
    );

    const handleSearch = (value: string) => {
        onControlledSearchChange?.(value);
        setInternalSearch(value);
        setInternalPage(1);
    };

    const handleSort = (key: string) => {
        const nextDir: TTableSortDirection =
            currentSort?.key === key && currentSort?.direction === 'asc' ? 'desc' : 'asc';
        const next: ITableSortConfig = { key, direction: nextDir };
        onControlledSort?.(key, nextDir);
        setInternalSort(next);
    };

    const handlePageChange = (page: number) => {
        onControlledPageChange?.(page);
        setInternalPage(page);
    };

    const processed = useMemo(() => {
        if (isServerSide) return rows;

        let data = [...rows];

        if (filterTags.length > 0) {
            data = data.filter((row) => (onFilterRow ? onFilterRow(row, filterTags) : true));
        }

        if (search) {
            const query = search.toLowerCase();
            data = data.filter((row) =>
                flatColumns.some((col) => {
                    if (col.searchable === false) return false;
                    const value = (row as Record<string, unknown>)[col.key];
                    return value != null && String(value).toLowerCase().includes(query);
                }),
            );
        }

        if (currentSort) {
            const { key, direction } = currentSort;
            data = [...data].sort((a, b) => {
                const av = (a as Record<string, unknown>)[key];
                const bv = (b as Record<string, unknown>)[key];
                if (av == null) return 1;
                if (bv == null) return -1;
                if (av < bv) return direction === 'asc' ? -1 : 1;
                if (av > bv) return direction === 'asc' ? 1 : -1;
                return 0;
            });
        }

        return data;
    }, [rows, search, currentSort, flatColumns, isServerSide, filterTags, onFilterRow]);

    const totalRows = controlledTotalRows ?? processed.length;
    const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
    // A list that shrank (refresh, filter, deletion) must not leave us on a page that no longer exists.
    const currentPage = useExistingPage(requestedPage, totalRows, pageSize, onControlledPageChange);
    const paginatedRows = isServerSide
        ? processed
        : processed.slice((currentPage - 1) * pageSize, currentPage * pageSize);

    const emptyState = (
        <div className="flex flex-col items-center gap-2.5 px-4 py-14">
            <div className="flex size-11 items-center justify-center rounded-full bg-gray-100">
                <Icon name={IconComponentsEnum.search} size={ESize.md} color="text-gray-400" />
            </div>
            <Label color="text-gray-500" variant={EVariantLabel.bodySmall}>
                {resolvedEmptyMessage}
            </Label>
        </div>
    );

    return (
        <div
            className={twMerge(
                'w-full overflow-hidden rounded-2xl border border-gray-200 bg-white',
                className,
            )}
        >
            {searchable && (
                <div className="border-b border-gray-100 px-4 py-4 sm:px-5">
                    <TableSearchBar
                        searchValue={search}
                        onSearchChange={handleSearch}
                        primaryAction={primaryAction}
                        filterTags={filterTags}
                        onRemoveTag={onRemoveTag}
                        onReset={onReset}
                        placeholder={placeholder}
                        onAddTag={onAddTag}
                        clearSearchOnAddTag={clearSearchOnAddTag}
                        onClickFilter={onClickFilter}
                    />
                </div>
            )}

            {isLoading ? (
                <TableSkeleton rows={Math.min(pageSize, 6)} columns={flatColumns.length} />
            ) : (
                <div className="relative" aria-busy={isRefreshing || undefined}>
                    {/* Only over the rows: the search and the page buttons stay usable. */}
                    {isRefreshing ? <RefreshOverlay /> : null}
                    <div className="hidden overflow-x-auto laptop:block">
                        <table className={twMerge('min-w-full table-auto border-collapse', tableClassName)}>
                            <thead>
                                <tr>
                                    {flatColumns.map(({ key, ...colRest }) => (
                                        <TableColumnHeader
                                            key={key}
                                            {...colRest}
                                            keyCol={key}
                                            currentSortDirection={
                                                currentSort?.key === key
                                                    ? (currentSort.direction as TSortDirection)
                                                    : null
                                            }
                                            onSort={handleSort}
                                        />
                                    ))}
                                    {actions && (
                                        <th
                                            scope="col"
                                            className="sticky top-0 z-10 w-14 border-b border-gray-100 bg-gray-25 px-3 py-3 text-end"
                                        >
                                            <span className="sr-only">{tCommon('actions')}</span>
                                        </th>
                                    )}
                                </tr>
                            </thead>

                            <tbody>
                                {paginatedRows.length > 0 ? (
                                    paginatedRows.map((row, index) => (
                                        <TableRow
                                            key={getRowKey(row, index)}
                                            row={row}
                                            rowIndex={index}
                                            columns={flatColumns}
                                            onClickRow={onClickRow}
                                            className={getRowClassName?.(row, index)}
                                            actionSlot={
                                                actions ? (
                                                    <TableActionMenu
                                                        actions={actions}
                                                        row={row}
                                                        rowIndex={index}
                                                        busy={isRowBusy?.(row)}
                                                    />
                                                ) : undefined
                                            }
                                        />
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={flatColumns.length + (actions ? 1 : 0)}>
                                            {emptyState}
                                        </td>
                                    </tr>
                                )}
                            </tbody>

                            {footerRow && (
                                <tfoot className="border-t border-gray-200 bg-gray-50/70 font-semibold text-gray-900">
                                    <tr>
                                        {flatColumns.map((col) => (
                                            <td
                                                key={`footer-${col.key}`}
                                                style={col.width ? { width: col.width } : undefined}
                                                className={twMerge('px-4 py-3 align-middle', col.numeric && 'text-end', col.cellClassName)}
                                            >
                                                {footerRow[col.key] ?? null}
                                            </td>
                                        ))}
                                        {actions && <td className="w-14" />}
                                    </tr>
                                </tfoot>
                            )}
                        </table>
                    </div>

                    <div className="laptop:hidden">
                        {paginatedRows.length > 0 ? (
                            paginatedRows.map((row, index) => (
                                <MobileTableRow
                                    key={getRowKey(row, index)}
                                    row={row}
                                    rowIndex={index}
                                    columns={flatColumns}
                                    actions={actions}
                                    busy={isRowBusy?.(row)}
                                    onClickRow={onClickRow}
                                    className={getRowClassName?.(row, index)}
                                    collapsible={mobileCollapsible}
                                    defaultExpanded={mobileDefaultExpanded}
                                />
                            ))
                        ) : (
                            emptyState
                        )}

                        {footerRow && (
                            <div className="border-t border-gray-200 bg-gray-50/70 px-4 py-3 flex flex-wrap justify-end gap-x-6 gap-y-1 text-sm font-semibold text-gray-900">
                                {Object.entries(footerRow).map(([key, val]) => (
                                    <div key={key}>
                                        <span className="text-gray-500 font-normal mr-1.5">
                                            {flatColumns.find((c) => c.key === key)?.label ?? key}:
                                        </span>
                                        {val}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {footer && footer.length > 0 && (
                        <div className={twMerge('border-t border-gray-100', footerClassName)}>
                            {footer.map((item, index) => (
                                <div key={index} className="border-b border-gray-100 last:border-b-0">
                                    {item}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {!isLoading && totalPages > 1 && (
                <TablePagination
                    page={currentPage}
                    totalPages={totalPages}
                    totalRows={totalRows}
                    pageSize={pageSize}
                    onChange={handlePageChange}
                    labelPrev={labelPrev}
                    labelNext={labelNext}
                />
            )}
        </div>
    );
};

OrganismTable.Cell = TableCell;

type OrganismTableComponent = typeof OrganismTable & {
    Cell: typeof TableCell;
};

export default OrganismTable as OrganismTableComponent;
