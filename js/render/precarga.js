// Lo que solo sale en pantalla más tarde (piezas instanciadas que se crean al acercarse la cámara) apunta aquí una función que
// devuelve muestras de cada material. Se dibujan una vez en la pantalla de carga; si no, su sombreador se compila en plena
// carrera: medido, de 0,3 a 1,7 s de parón.
//   PRECARGA.push(() => [mallas])   las mallas se quitan solas; la geometría y el material no se tocan
export const PRECARGA = [];
