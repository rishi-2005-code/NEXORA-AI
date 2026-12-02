import {forwardRef} from "react";
const Image=forwardRef(({src,fittingType,originWidth,originHeight,focalPointX,focalPointY,quality,...props},ref)=><img ref={ref} src={src||"/vitalkin.svg"} {...props}/>);
Image.displayName="Image";
export {Image};
