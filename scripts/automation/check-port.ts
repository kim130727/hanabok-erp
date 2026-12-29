import type * as Host from "./contracts/v1/ports";
import type * as Product from "../../contracts/v1/ports";

type HostPorts = [Host.PaymentsPort];
type ProductPorts = [Product.PaymentsPort];

export const acceptHost = (ports: HostPorts): ProductPorts => ports;
export const acceptProduct = (ports: ProductPorts): HostPorts => ports;
