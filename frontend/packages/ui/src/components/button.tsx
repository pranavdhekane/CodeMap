import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 cursor-pointer items-center justify-center rounded-md border border-transparent font-sans text-sm font-medium whitespace-nowrap transition-colors duration-150 select-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-button-hover",
        outline: "border-hairline bg-surface-white text-ink hover:bg-row-hover",
        secondary:
          "border-hairline bg-surface-container text-ink hover:border-ink hover:bg-surface-white",
        ghost: "border-transparent text-ink hover:bg-surface-container",
        destructive:
          "bg-destructive text-primary-foreground hover:bg-destructive/90",
        link: "h-auto border-transparent p-0 text-accent underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 gap-2 px-4 py-2",
        sm: "h-9 gap-1.5 px-3 py-1.5 text-sm",
        lg: "h-11 gap-2 px-5 py-2.5 text-sm",
        icon: "size-10 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
