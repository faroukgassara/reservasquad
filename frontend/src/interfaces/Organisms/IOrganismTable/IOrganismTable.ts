import { ReactNode } from 'react';
import { IconComponentsEnum } from '@/Enum/Enum';

export type TSortDirection = 'asc' | 'desc' | null;
export type TTableSortDirection = 'asc' | 'desc';

export interface ITableSortConfig {
    key: string;
    direction: TTableSortDirection;
}

export interface ITableCell {
    mainText?: string;
    supportingText?: string;
    leftChildren?: ReactNode;
    rightChildren?: ReactNode;
    cellClassName?: string;
    /** Let a long main text wrap onto several lines instead of being cut with an ellipsis. */
    wrap?: boolean;
}

export interface ITableAction<TRow = unknown> {
    label: string;
    iconName?: IconComponentsEnum;
    onClick: (row: TRow, rowIndex: number) => void;
    isVisible?: (row: TRow) => boolean;
}

export interface ITableActionMenu<TRow = unknown> {
    actions: ITableAction<TRow>[];
    row: TRow;
    rowIndex: number;
    trigger?: ReactNode;
}

/** On a phone card: `title` names the card, `primary` is always visible, the rest is behind « détails ». */
export type TMobileColumnLayout = 'title' | 'primary' | 'secondary' | 'hidden';

export interface IHeaderElement<TRow = unknown> {
    value: string;
    label: string;
    render?: (value: unknown, row: TRow) => ReactNode;
    sortable?: boolean;
    width?: string;
    cellClassName?: string;
    headerClassName?: string;
    /** Amounts and counts: right-aligned (end-aligned in RTL) so figures line up across rows. */
    numeric?: boolean;
    /** Set to false when the cell shows something other than this value, so the search box ignores it. Default: searched. */
    searchable?: boolean;
    /** Mobile (< md) card layout: 'primary' shows in the card header, 'secondary' goes inside the collapsible details, 'hidden' is omitted. Default: first column is primary, the rest secondary. */
    mobile?: TMobileColumnLayout;
}

export interface ITableColumn<TRow = unknown> {
    headerElement: IHeaderElement<TRow>;
}

export interface ITableColumnFlat<TRow = unknown> {
    key: string;
    label: string;
    render?: (value: unknown, row: TRow) => ReactNode;
    sortable?: boolean;
    width?: string;
    cellClassName?: string;
    headerClassName?: string;
    numeric?: boolean;
    /** Set to false when the cell shows something other than this value, so the search box ignores it. Default: searched. */
    searchable?: boolean;
    /** Mobile (< md) card layout: 'primary' shows in the card header, 'secondary' goes inside the collapsible details, 'hidden' is omitted. Default: first column is primary, the rest secondary. */
    mobile?: TMobileColumnLayout;
}

export interface ITableColumnHeader<TRow = unknown> {
    keyCol: string;
    label: string;
    render?: (value: unknown, row: TRow) => ReactNode;
    sortable?: boolean;
    width?: string;
    cellClassName?: string;
    headerClassName?: string;
    mobile?: TMobileColumnLayout;
    currentSortDirection: TSortDirection;
    onSort: (key: string) => void;
}

export interface ITableRow<TRow = unknown> {
    row: TRow;
    rowIndex: number;
    columns: ITableColumnFlat<TRow>[];
    actionSlot?: ReactNode;
    onClickRow?: (row: TRow, index: number) => void;
    className?: string;
}

export interface ITableSearchBar {
    searchValue: string;
    onSearchChange: (value: string) => void;
    onClickFilter?: () => void;
    primaryAction?: ReactNode;
    filterTags?: string[];
    onRemoveTag?: (tag: string) => void;
    onReset?: () => void;
    placeholder?: string;
    className?: string;
    onAddTag?: (tag: string) => void;
    clearSearchOnAddTag?: boolean;
}

export interface ITablePagination {
    page: number;
    totalPages: number;
    totalRows?: number;
    pageSize?: number;
    onChange: (page: number) => void;
    labelPrev?: string;
    labelNext?: string;
    className?: string;
}

export interface ITable<TRow = unknown> {
    columns: ITableColumn<TRow>[];
    rows: TRow[];
    searchable?: boolean;
    searchValue?: string;
    onSearchChange?: (value: string) => void;
    filterTags?: string[];
    onRemoveTag?: (tag: string) => void;
    onReset?: () => void;
    primaryAction?: ReactNode;
    placeholder?: string;
    sortConfig?: ITableSortConfig | null;
    onSort?: (key: string, direction: TTableSortDirection) => void;
    pageSize?: number;
    page?: number;
    totalRows?: number;
    onPageChange?: (page: number) => void;
    labelPrev?: string;
    labelNext?: string;
    onClickRow?: (row: TRow, index: number) => void;
    onClickFilter?: () => void;
    actions?: ITableAction<TRow>[];
    footer?: ReactNode[];
    footerRow?: Record<string, ReactNode>;
    /** First load: nothing to show yet. */
    isLoading?: boolean;
    /** Another page, search or filter is loading while the old rows are still shown. */
    isRefreshing?: boolean;
    /** A row whose action is running: its menu becomes a spinner. */
    isRowBusy?: (row: TRow) => boolean;
    emptyMessage?: string;
    className?: string;
    tableClassName?: string;
    footerClassName?: string;
    onFilterRow?: (row: TRow, tags: string[]) => boolean;
    onAddTag?: (tag: string) => void;
    clearSearchOnAddTag?: boolean;
    /** Extra classes for a data row / mobile card (e.g. cancelled reservations). */
    getRowClassName?: (row: TRow, index: number) => string | undefined;
    /** Allow collapsing secondary columns into a details section on mobile cards (default true). */
    mobileCollapsible?: boolean;
    /** Start mobile secondary details expanded (default false). */
    mobileDefaultExpanded?: boolean;
}

export type IOrganismTable<TRow = unknown> = ITable<TRow>;
