import clsx from 'clsx'
import { Fragment, type ReactNode, useEffect, useState } from 'react'
import Select, {
  type GroupBase,
  type MenuListProps,
  type MenuPlacement,
  type MultiValue,
  type MultiValueProps,
  type NoticeProps,
  type OptionProps,
  type Props as SelectProps,
  type SingleValue,
  type SingleValueProps,
  components,
} from 'react-select'
import CreatableSelect from 'react-select/creatable'
import { match } from 'ts-pattern'
import { type Value } from '@qovery/shared/interfaces'
import { twMerge } from '@qovery/shared/util-js'
import { Icon } from '../../icon/icon'
import { LoaderSpinner } from '../../loader-spinner/loader-spinner'
import { Tooltip } from '../../tooltip/tooltip'

export interface InputSelectProps {
  className?: string
  label?: string
  value?: string | string[]
  options: Value[]
  disabled?: boolean
  hint?: ReactNode
  error?: string
  onChange?: (e: string | string[]) => void
  onInputChange?: (e: string) => void
  dataTestId?: string
  isMulti?: true
  portal?: boolean
  isSearchable?: boolean
  isClearable?: boolean
  menuListButton?: {
    label: string
    onClick: () => void
    icon?: ReactNode
    title?: string
  }
  /** Wrap labels in the menu and show multiple selections as a single clipped line in the control. */
  wrapOptionLabels?: boolean
  isFilter?: boolean
  autoFocus?: boolean
  placeholder?: string
  maxMenuHeight?: number
  menuPlacement?: MenuPlacement
  filterOption?: 'fuzzy' | 'startsWith' | ((option: Value, inputValue: string) => boolean)
  isCreatable?: boolean
  isLoading?: boolean
  minInputLength?: number
  formatCreateLabel?: ((inputValue: string) => ReactNode) | undefined
  isValidNewOption?: (inputValue: string) => boolean
}

// react-select forwards unknown props through `selectProps`, which lets the renderers below stay at module level.
// Their identity must remain stable: a new component type on each render remounts the whole menu, which detaches the
// option under the pointer and swallows in-flight clicks.
type InputSelectCustomProps = Pick<InputSelectProps, 'menuListButton' | 'minInputLength' | 'wrapOptionLabels'>

// Read the custom props forwarded by `InputSelect` back from react-select's `selectProps`.
const getCustomProps = ({ selectProps }: { selectProps: unknown }) => selectProps as InputSelectCustomProps

const MenuList = (props: MenuListProps<Value, true, GroupBase<Value>>) => {
  const { menuListButton } = getCustomProps(props)

  return (
    <div role="listbox">
      <components.MenuList {...props}>
        {menuListButton && (
          <div
            className={twMerge(
              clsx('flex h-9 items-start p-1', {
                'justify-between': menuListButton.title,
                'justify-end': !menuListButton.title,
              })
            )}
          >
            {menuListButton.title && <span className="text-sm font-medium text-neutral">{menuListButton.title}</span>}
            <button
              type="button"
              data-testid="input-menu-list-button"
              className="inline-flex items-center gap-1 text-sm font-medium text-brand transition duration-100 hover:text-brand-hover"
              onClick={menuListButton.onClick}
            >
              {menuListButton.label}
              <Icon iconName="circle-plus" iconStyle="regular" className="text-xs leading-5" />
            </button>
          </div>
        )}
        {props.children}
      </components.MenuList>
    </div>
  )
}

const Option = (props: OptionProps<Value, true, GroupBase<Value>>) => {
  const optionContent = (
    <components.Option {...props}>
      {props.isMulti ? (
        <span className="input-select__checkbox">
          {props.isSelected && <Icon iconName="check" className="text-xs" />}
        </span>
      ) : props.isSelected ? (
        <Icon iconName="check" className="w-4 text-brand" />
      ) : props.data.icon ? (
        <div className="flex h-full w-4 items-center justify-center">{props.data.icon}</div>
      ) : (
        <Icon iconName="check" className="w-4 opacity-0" />
      )}
      <label
        className={clsx(
          'ml-1 flex min-w-0 flex-col gap-0.5 text-sm',
          getCustomProps(props).wrapOptionLabels ? 'whitespace-normal [overflow-wrap:anywhere]' : 'truncate'
        )}
      >
        {props.label}
        {props.data.description && <span className="font-normal">{props.data.description}</span>}
      </label>
    </components.Option>
  )

  return (
    <div>
      {props.data.isDisabled && props.data.disabledTooltip ? (
        <Tooltip content={props.data.disabledTooltip} classNameTrigger="block">
          <div>{optionContent}</div>
        </Tooltip>
      ) : (
        optionContent
      )}
    </div>
  )
}

const MultiValueLabel = (props: MultiValueProps<Value, true, GroupBase<Value>>) => {
  const values = props.getValue()
  const color = props.selectProps.isDisabled ? 'text-neutral-subtle' : 'text-neutral'

  if (getCustomProps(props).wrapOptionLabels) {
    if (props.index !== 0 || props.selectProps.inputValue) return null
    return (
      <span className={clsx('mr-1 min-w-0 truncate text-sm', color)}>
        {values.map((option, index) => (
          <Fragment key={option.value}>
            {index > 0 && ', '}
            <span>{option.label}</span>
          </Fragment>
        ))}
      </span>
    )
  }

  return (
    <span className={clsx('mr-1 flex text-sm', color)}>
      {props.data.label}
      {props.index + 1 !== values.length && ', '}
    </span>
  )
}

const SingleValueLabel = (props: SingleValueProps<Value>) => (
  <span
    className={twMerge(
      clsx('mr-1 text-sm', {
        'text-neutral-subtle': props.selectProps.isDisabled,
        'text-neutral': !props.selectProps.isDisabled,
      })
    )}
  >
    {props.data.label}
    {props.data.description ? `: ${props.data.description}` : ''}
  </span>
)

const NoOptionsMessage = (props: NoticeProps<Value>) => {
  const value = props.selectProps.inputValue

  const { minInputLength = 0 } = getCustomProps(props)

  if (value.length <= minInputLength) {
    return (
      <components.NoOptionsMessage {...props}>
        <div className="px-3 py-1 text-center">
          <p className="text-xs font-medium text-neutral">Search input must be at least {minInputLength} characters.</p>
        </div>{' '}
      </components.NoOptionsMessage>
    )
  }

  return (
    <components.NoOptionsMessage {...props}>
      <div className="px-3 py-6 text-center">
        <Icon iconName="wave-pulse" className="text-neutral" />
        <p className="mt-1 text-xs font-medium text-neutral">No result for this search</p>
      </div>
    </components.NoOptionsMessage>
  )
}

const LoadingMessage = (props: NoticeProps<Value>) => {
  return (
    <components.LoadingMessage {...props}>
      <div className="flex justify-center">
        <LoaderSpinner className="w-4" />
      </div>
    </components.LoadingMessage>
  )
}

const selectComponents = {
  Option,
  MultiValue: MultiValueLabel,
  SingleValue: SingleValueLabel,
  NoOptionsMessage,
  MenuList,
  LoadingMessage,
}

export function InputSelect({
  className = '',
  label,
  value,
  options,
  disabled,
  hint,
  error,
  portal,
  onChange,
  onInputChange,
  dataTestId,
  isMulti = undefined,
  isSearchable = false,
  isClearable = false,
  isFilter = false,
  isLoading = false,
  autoFocus = false,
  placeholder,
  menuListButton,
  wrapOptionLabels,
  menuPlacement = 'auto',
  maxMenuHeight = 300,
  filterOption = 'fuzzy',
  isCreatable = false,
  minInputLength = 0,
  formatCreateLabel,
  isValidNewOption,
}: InputSelectProps) {
  const [focused, setFocused] = useState(false)
  const [selectedItems, setSelectedItems] = useState<MultiValue<Value> | SingleValue<Value>>([])
  const [selectedValue, setSelectedValue] = useState<string | string[]>([])

  const hasFocus = focused
  const hasError = error ? 'input--error' : ''

  const handleChange = (values: MultiValue<Value> | SingleValue<Value>) => {
    setSelectedItems(values)

    if (isMulti) {
      const vals = (values as MultiValue<Value>).map((value) => value.value)
      onChange && onChange(vals)
      setSelectedValue(vals)
    } else {
      if (values) {
        onChange && onChange((values as Value).value)
        setSelectedValue((values as Value).value)
      }
    }
  }

  useEffect(() => {
    const items = options.filter((option) => {
      if (isMulti) {
        return (value as string[])?.includes(option.value)
      } else {
        if (Array.isArray(value)) {
          return (value as string[])?.includes(option.value)
        } else {
          return option.value === (value as string)
        }
      }
    })

    items && setSelectedItems(items)
    if (isMulti) {
      setSelectedValue(items.map((item) => item.value))
    } else {
      if (items && items.length > 0) {
        setSelectedValue(items[0]?.value)
      } else {
        setSelectedValue([])
      }
    }
  }, [value, isMulti, options])

  const currentIcon = options.find((option) => option.value === selectedValue)
  const hasIcon = !isMulti && currentIcon?.icon
  const hasSelectedValue = Array.isArray(selectedValue) ? selectedValue.length > 0 : selectedValue.length > 0
  const hasLabelUp = hasFocus || hasSelectedValue || Boolean(placeholder) || Boolean(hasIcon) ? 'input--label-up' : ''

  const inputActions =
    hasFocus && !disabled
      ? '!border-brand-strong input--focused'
      : disabled
        ? '!bg-surface-neutral-subtle !border-neutral !pointer-events-none'
        : hasError
          ? 'input--error'
          : ''

  const selectProps: SelectProps<Value, true, GroupBase<Value>> & InputSelectCustomProps = {
    autoFocus,
    options,
    isMulti,
    components: selectComponents,
    wrapOptionLabels,
    menuListButton,
    minInputLength,
    name: label,
    isLoading,
    inputId: label,
    menuPlacement,
    maxMenuHeight,
    closeMenuOnSelect: !isMulti,
    closeMenuOnScroll: portal
      ? (e: Event) => {
          const target = e.target as HTMLElement | null
          return !!target && !target.closest('.input-select__menu-list')
        }
      : false,
    onChange: handleChange,
    onInputChange,
    classNamePrefix: 'input-select',
    hideSelectedOptions: false,
    isSearchable,
    placeholder,
    isClearable,
    isDisabled: disabled,
    value: selectedItems,
    menuPortalTarget: portal ? document.body : undefined,
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
    styles: {
      menu: (base) => ({
        ...base,
        backgroundColor: 'var(--neutral-1)',
        borderRadius: '6px',
        borderColor: 'var(--neutral-6)',
      }),
      menuList: (base) => ({
        ...base,
        backgroundColor: 'var(--neutral-1)',
      }),
      menuPortal: (base) => ({
        ...base,
        zIndex: 90,
        pointerEvents: 'auto',
        marginTop: `-${document.body.style.marginTop ? document.body.style.marginTop : 0}`,
      }),
    },
    defaultMenuIsOpen: isFilter ? true : undefined,
    filterOption:
      typeof filterOption === 'function'
        ? filterOption
        : match(filterOption)
            .with('fuzzy', () => undefined)
            .with(
              'startsWith',
              () =>
                ({ value }: Value, inputValue: string) =>
                  value?.startsWith(inputValue.toLowerCase()) ?? false
            )
            .exhaustive(),
  }

  const SelectComponent = isCreatable ? CreatableSelect : Select

  return (
    <div className={className}>
      <div
        className={twMerge(
          clsx('input input--select', inputActions, {
            'input--has-icon': hasIcon,
            '!border-neutral !bg-surface-neutral-subtle': disabled,
            'input--filter': isFilter,
          }),
          hasLabelUp
        )}
        data-testid={dataTestId || 'select'}
      >
        {hasIcon && (
          <div
            data-testid="selected-icon"
            className="absolute left-0 top-0 flex h-full w-12 items-center justify-center"
          >
            {currentIcon.icon}
          </div>
        )}
        {label && (
          <label
            htmlFor={label}
            className={twMerge(
              'input__label',
              hasFocus ? 'text-xs' : 'translate-y-[7px] text-sm',
              !!hasIcon && 'ml-8',
              disabled && '!text-neutral-subtle'
            )}
          >
            {label}
          </label>
        )}
        <SelectComponent
          data-testid="select-react-select"
          {...selectProps}
          isValidNewOption={isValidNewOption}
          formatCreateLabel={formatCreateLabel ?? ((value) => `Select "${value}"`)}
        />
        <input type="hidden" name={label} value={selectedValue} />
        {!isFilter && (
          <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2">
            <Icon
              iconName="angle-down"
              iconStyle="solid"
              className={twMerge(
                clsx('text-sm', {
                  'text-neutral-disabled': disabled,
                  'text-neutral-subtle': !disabled,
                })
              )}
            />
          </div>
        )}
        {currentIcon?.onClickEditable && (
          <div
            data-testid="selected-edit-icon"
            className="absolute right-8 top-[10px] flex h-8 w-8 cursor-pointer items-center justify-center text-sm text-neutral-subtle"
            onClick={(event) => {
              event.stopPropagation()
              currentIcon.onClickEditable && currentIcon.onClickEditable()
            }}
          >
            <Icon iconName="pen" />
          </div>
        )}
      </div>
      {hint && !error && <p className="mt-0.5 px-3 text-xs font-normal text-neutral-subtle">{hint}</p>}
      {error && <p className="mt-0.5 px-3 text-xs font-medium text-negative">{error}</p>}
    </div>
  )
}

export default InputSelect
