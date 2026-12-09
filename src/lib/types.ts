export type Track={id:string;title:string;artist:string;album?:string;cover?:string;audio?:string;dl?:string;src:'sonora'|'jamendo'|'audius'|'local'|'meta';ext?:string;dur?:number;genre?:string;downloadable?:boolean;local?:boolean};
export type PL={id:string;name:string;tracks:Track[]};
