import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 cursor-pointer items-center justify-center rounded-none border font-sans text-[13px] font-medium tracking-[0.01em] whitespace-nowrap transition-colors duration-150 select-none disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "border-ink bg-transparent text-ink hover:bg-ink hover:text-paper",
        outline:
          "border-hairline-strong bg-transparent text-ink hover:border-ink hover:bg-ink hover:text-paper",
        secondary:
          "border-ink bg-ink text-paper hover:bg-button-hover hover:border-button-hover",
        ghost:
          "border-transparent text-muted-foreground hover:text-ink",
        destructive:
          "border-destructive bg-transparent text-destructive hover:bg-destructive hover:text-white",
        link: "h-auto border-transparent p-0 text-accent underline underline-offset-4 hover:opacity-80",
      },
      size: {
        default: "h-10 gap-2 px-5 py-2",
        sm: "h-9 gap-1.5 px-3.5 py-1.5 text-[12.5px]",
        lg: "h-11 gap-2.5 px-7 py-2.5 text-[14px]",
        icon: "size-9 p-0",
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
