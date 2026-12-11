import type { ReactNode } from "react";

interface Props {
  eyebrow: string;
  title: string;
  lead: ReactNode;
  // Under the lead, like the install step's numbered list
  details?: ReactNode;
  // The phone, below the text on a phone and beside it on PC
  stage: ReactNode;
}

export function Slide({ eyebrow, title, lead, details, stage }: Props) {
  return (
    <section className="flex min-w-0 flex-[0_0_100%] snap-start snap-always justify-center">
      <div className="grid w-full max-w-[1080px] grid-rows-[auto_minmax(0,1fr)] gap-3 px-5 pt-4.5 md:grid-cols-2 md:grid-rows-[minmax(0,1fr)] md:items-center md:gap-12 md:px-10 md:pt-0">
        <div>
          <p className="text-xs font-bold tracking-wider text-accent-ink uppercase">{eyebrow}</p>
          <h2 className="mt-1.5 text-[25px] leading-[1.1] font-extrabold tracking-tight md:text-[46px]">{title}</h2>
          <p className="mt-1.5 max-w-[34em] text-[15px] leading-[1.45] text-muted md:mt-2 md:text-[19px]">{lead}</p>
          {details}
        </div>
        {stage}
      </div>
    </section>
  );
}
