"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

const GROUP_ACTIVE =
  "rounded-lg !h-9 !bg-transparent text-[13px] font-medium !text-[#8eb7ff] hover:!bg-white/10 hover:!text-[#8eb7ff] data-[active=true]:!bg-transparent data-[active=true]:!text-[#8eb7ff]";
const GROUP_IDLE =
  "rounded-lg !h-9 !bg-transparent text-[13px] !text-white/75 hover:!bg-white/10 hover:!text-white";

const CHILD_ACTIVE =
  "rounded-md !h-8 !bg-transparent text-[13px] font-medium !text-[#8eb7ff] hover:!bg-white/10 hover:!text-[#8eb7ff] data-[active=true]:!bg-transparent data-[active=true]:!text-[#8eb7ff]";
const CHILD_IDLE =
  "rounded-md !h-8 !bg-transparent text-[13px] !text-white/60 hover:!bg-white/10 hover:!text-white";

/**
 * A sidebar entry that expands to show several related links.
 *
 * - Expanded sidebar: the row toggles a sub-list of links.
 * - Collapsed (icon-only) sidebar: the row opens a flyout menu with the same links.
 * - Opens automatically while one of its links is the current page.
 *
 * `items` is `[{ title, href, icon, isActive }]`.
 */
export function SidebarGroupMenu({ title, icon: Icon, items }) {
  const { state, isMobile, setOpenMobile } = useSidebar();
  const anyActive = items.some((item) => item.isActive);
  const [open, setOpen] = useState(anyActive);

  useEffect(() => {
    if (anyActive) setOpen(true);
  }, [anyActive]);

  const isIconOnly = state === "collapsed" && !isMobile;
  const groupClass = anyActive ? GROUP_ACTIVE : GROUP_IDLE;

  if (isIconOnly) {
    return (
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              type="button"
              isActive={anyActive}
              tooltip={title}
              className={groupClass}
            >
              <Icon className="h-4 w-4" />
              <span>{title}</span>
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="right"
            align="start"
            sideOffset={8}
            className="min-w-44 border-white/10 bg-[#0b0b0f] p-1.5 text-white"
          >
            {items.map((item) => (
              <DropdownMenuItem
                key={item.href}
                asChild
                className={cn(
                  "cursor-pointer rounded-md text-[13px] focus:bg-white/10 focus:text-white",
                  item.isActive ? "text-[#8eb7ff]" : "text-white/75"
                )}
              >
                <Link href={item.href} onClick={() => setOpenMobile(false)}>
                  {item.icon ? <item.icon className="h-4 w-4" /> : null}
                  <span>{item.title}</span>
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    );
  }

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        type="button"
        isActive={anyActive}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={groupClass}
      >
        <Icon className="h-4 w-4" />
        <span className="flex-1 truncate text-left">{title}</span>
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 shrink-0 text-white/50 transition-transform",
            open && "rotate-180"
          )}
        />
      </SidebarMenuButton>
      {open ? (
        <SidebarMenuSub className="mx-3.5 mt-0.5 border-white/10 px-2.5 py-0.5">
          {items.map((item) => (
            <SidebarMenuSubItem key={item.href}>
              <SidebarMenuSubButton
                asChild
                isActive={item.isActive}
                className={item.isActive ? CHILD_ACTIVE : CHILD_IDLE}
              >
                <Link href={item.href} onClick={() => setOpenMobile(false)}>
                  <span>{item.title}</span>
                </Link>
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      ) : null}
    </SidebarMenuItem>
  );
}
