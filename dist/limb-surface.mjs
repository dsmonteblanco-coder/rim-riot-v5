// A ring is an ellipse in the frame perpendicular to its limb tangent.
// Its surface normal is the radial gradient of that ellipse, with a
// tangent term for the local taper (so the calf and forearm shade softly).
export function ringVertex(pos,n,idx,c,u,w,t,sa,co,r0,r1,taper0,taper1){
 const a=sa*r0,b=-co*r1;
 pos.setXYZ(idx,c.x+u.x*a+w.x*b,c.y+u.y*a+w.y*b,c.z+u.z*a+w.z*b);
 const nu=sa/r0,nw=-co/r1,nt=-(sa*sa*taper0/r0+co*co*taper1/r1);
 const x=u.x*nu+w.x*nw+t.x*nt,y=u.y*nu+w.y*nw+t.y*nt,z=u.z*nu+w.z*nw+t.z*nt;
 const m=1/Math.sqrt(x*x+y*y+z*z||1);
 n.setXYZ(idx,x*m,y*m,z*m);
}
